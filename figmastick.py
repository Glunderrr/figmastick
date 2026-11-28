"""figmastick — shared core: local job server + client library for the Figma bridge.

    client (CLI / MCP)  --POST /run-->  server (127.0.0.1:3055)  <--long-poll /next--  Claude Bridge plugin
                                                                   --POST /result-->

The plugin runs inside Figma Desktop, so code executes in the file the user has open.
Python stdlib only. Runtime state (token, log, exports) lives in ~/.figmastick
(override with FIGMASTICK_STATE), never in the repository.

Security: the server binds 127.0.0.1 only, rejects foreign Host headers (DNS rebinding),
and /run + /stop + /status need the secret token from ~/.figmastick/token (mode 600).
The plugin itself never needs the token — it only polls for jobs and posts results.
"""
from __future__ import annotations

import base64
import hmac
import itertools
import json
import os
import secrets
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

VERSION = "0.4.0"
ROOT = Path(__file__).resolve().parent
PORT = int(os.environ.get("FIGMASTICK_PORT") or os.environ.get("FIGMA_BRIDGE_PORT") or "3055")  # plugin/ui.html + manifest also say 3055
BASE = f"http://127.0.0.1:{PORT}"
STATE = Path(os.environ.get("FIGMASTICK_STATE") or os.environ.get("FIGMA_BRIDGE_STATE")
             or "~/.figmastick").expanduser()
_LEGACY_STATE = Path("~/.figma-bridge").expanduser()  # pre-0.4 name: move it over once
if not os.environ.get("FIGMASTICK_STATE") and not STATE.exists() and _LEGACY_STATE.is_dir():
    _LEGACY_STATE.rename(STATE)
OUT_DIR = STATE / "out"        # exports the user asked for: kept
SHOTS_DIR = STATE / "shots"    # look-and-check screenshots: wiped when the plugin window closes
LOG = STATE / "server.log"
TOKEN_FILE = STATE / "token"

POLL_WAIT = 1      # seconds a /next poll is held open (short: Figma drops long requests)
ALIVE_WINDOW = 5   # plugin counts as connected if it polled this recently
ACK_WINDOW = 6     # a delivered job without ack this long was lost on a dead poll -> requeue
CLOSED_AFTER = 10  # no poll for this long after being connected = plugin window was closed
PLUGIN_ROUTES = {"/next", "/result", "/ack", "/log"}
ALLOWED_HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}

PAUSED_HELP = ("The designer paused Claude Bridge in Figma. Wait until they press Resume in the plugin "
               "window; do not retry in a loop.")
NOT_CONNECTED_HELP = ("Figma plugin not connected. Open the target file in Figma Desktop and run "
                      "Plugins > Development > Claude Bridge (its window must say 'connected').")


class BridgeError(Exception):
    """kind: 'not_connected' | 'paused' | 'timeout' | 'server' | 'script'"""

    def __init__(self, kind: str, message: str, logs: list | None = None):
        super().__init__(message)
        self.kind = kind
        self.logs = logs or []


def token() -> str:
    STATE.mkdir(parents=True, exist_ok=True)
    if not TOKEN_FILE.exists():
        fd = os.open(TOKEN_FILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(secrets.token_urlsafe(32))
    return TOKEN_FILE.read_text().strip()


# ======================================================================= server
class State:
    def __init__(self):
        self.lock = threading.Condition()
        self.queue: list[dict] = []
        self.results: dict[str, dict] = {}
        self.ids = itertools.count(1)
        self.last_seen = 0.0
        self.file = ""
        self.page = ""
        self.delivered: dict[str, tuple[dict, float]] = {}  # handed out, not yet acked
        self.events: list[str] = []
        self.token = ""
        self.paused = False

    def event(self, s: str):
        self.events = (self.events + [time.strftime("%H:%M:%S ") + s])[-30:]


S = State()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *a):  # quiet; errors still go to stderr
        pass

    def _send(self, code: int, obj=None):
        body = b"" if obj is None else json.dumps(obj).encode()
        self.send_response(code)
        # CORS only for the routes the plugin's UI iframe uses; never for /run or /status.
        if urlparse(self.path).path in PLUGIN_ROUTES or self.command == "OPTIONS":
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        if obj is not None:
            self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}")

    def _host_ok(self) -> bool:
        if self.headers.get("Host", "") in ALLOWED_HOSTS:
            return True
        self._send(403, {"error": "bad host"})
        return False

    def _authed(self) -> bool:
        if hmac.compare_digest(self.headers.get("X-Bridge-Token", ""), S.token):
            return True
        self._send(401, {"ok": False, "error": "bad or missing token"})
        return False

    def do_OPTIONS(self):
        if self._host_ok():
            self._send(204)

    def do_GET(self):
        if not self._host_ok():
            return
        u = urlparse(self.path)
        if u.path == "/next":
            q = parse_qs(u.query)
            deadline = time.time() + POLL_WAIT
            with S.lock:
                S.last_seen = time.time()
                S.file = q.get("file", [S.file])[0]
                S.page = q.get("page", [S.page])[0]
                S.paused = q.get("paused", ["0"])[0] == "1"
                while (S.paused or not S.queue) and time.time() < deadline:
                    S.lock.wait(deadline - time.time())
                    S.last_seen = time.time()
                # paused by the designer: stay visible as "paused", hand out nothing
                job = S.queue.pop(0) if (S.queue and not S.paused) else None
                if job:
                    S.delivered[job["id"]] = (job, time.time())
                    S.event(f"delivered {job['id']}")
            try:
                return self._send(200, job) if job else self._send(204)
            except OSError:
                if job:
                    with S.lock:
                        S.event(f"poll dead, requeue {job['id']}")
                        S.delivered.pop(job["id"], None)
                        S.queue.insert(0, job)
                        S.lock.notify_all()
                return
        if u.path == "/ping":  # unauthenticated liveness + version, nothing else
            return self._send(200, {"server": "ok", "version": VERSION})
        if u.path == "/status":
            if not self._authed():
                return
            age = time.time() - S.last_seen
            return self._send(200, {
                "server": "ok",
                "version": VERSION,
                "plugin": ("not connected" if age >= ALIVE_WINDOW
                           else "paused" if S.paused else "connected"),
                "file": S.file, "page": S.page,
                "queued": len(S.queue),
                "last_poll_s_ago": round(age, 1),
                "events": S.events[-12:],
            })
        self._send(404, {"error": "no route"})

    def do_POST(self):
        if not self._host_ok():
            return
        u = urlparse(self.path)
        if u.path == "/result":
            r = self._body()
            with S.lock:
                S.results[r["id"]] = r
                S.delivered.pop(r["id"], None)
                S.event(f"result {r['id']} ok={r.get('ok')}")
                S.lock.notify_all()
            return self._send(204)
        if u.path == "/ack":
            r = self._body()
            with S.lock:
                S.delivered.pop(r["id"], None)
                S.event(f"ack {r['id']}")
            return self._send(204)
        if u.path == "/log":
            r = self._body()
            with S.lock:
                S.event("plugin: " + str(r.get("msg"))[:300])
            return self._send(204)
        if u.path == "/run":
            if not self._authed():
                return
            req = self._body()
            timeout = float(req.get("timeout", 120))
            with S.lock:
                if time.time() - S.last_seen > ALIVE_WINDOW:
                    return self._send(503, {"ok": False, "error": "plugin not connected"})
                if S.paused:
                    return self._send(423, {"ok": False, "error": "paused by the designer"})
                jid = f"j{next(S.ids)}"
                label = str(req.get("label") or "Running a script")[:120]
                S.queue.append({"id": jid, "code": req["code"], "label": label})
                S.lock.notify_all()
                deadline = time.time() + timeout
                S.event(f"queued {jid}")
                while jid not in S.results and time.time() < deadline:
                    S.lock.wait(min(1.0, deadline - time.time()))
                    d = S.delivered.get(jid)
                    if d and time.time() - d[1] > ACK_WINDOW:  # eaten by a dead poll
                        S.delivered.pop(jid)
                        S.queue.insert(0, d[0])
                        S.event(f"no ack, requeue {jid}")
                        S.lock.notify_all()
                res = S.results.pop(jid, None)
                if res is None:  # drop it if the plugin never picked it up
                    S.queue = [j for j in S.queue if j["id"] != jid]
                    S.delivered.pop(jid, None)
                    S.event(f"timeout {jid}")
            if res is None:
                return self._send(504, {"ok": False, "error": f"timeout after {timeout:.0f}s"})
            return self._send(200, res)
        if u.path == "/stop":
            if not self._authed():
                return
            self._send(204)
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return
        self._send(404, {"error": "no route"})


def clear_shots() -> int:
    n = 0
    if SHOTS_DIR.is_dir():
        for f in SHOTS_DIR.iterdir():
            if f.is_file():
                f.unlink(missing_ok=True)
                n += 1
    return n


def watch_plugin_close():
    """Delete check screenshots once the plugin window is closed (polls stop)."""
    was_connected = False
    while True:
        time.sleep(2)
        age = time.time() - S.last_seen
        if age < ALIVE_WINDOW:
            was_connected = True
        elif was_connected and age > CLOSED_AFTER:
            was_connected = False
            n = clear_shots()
            with S.lock:
                S.event(f"plugin window closed, removed {n} screenshot(s)")


def serve():
    S.token = token()
    clear_shots()  # leftovers from a server that was killed while the plugin was open
    threading.Thread(target=watch_plugin_close, daemon=True).start()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    srv.daemon_threads = True
    print(f"figmastick {VERSION} listening on {BASE}", flush=True)
    srv.serve_forever()


# ======================================================================= client
def http(method: str, path: str, obj=None, timeout=10.0):
    data = None if obj is None else json.dumps(obj).encode()
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={
        "Content-Type": "application/json", "X-Bridge-Token": token()})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, (json.loads(raw) if raw else None)
        except ValueError:
            return e.code, {"error": raw.decode(errors="replace")[:300]}


def server_version() -> str | None:
    """Version of the running server, '' for a pre-0.2 server, None if nothing listens."""
    try:
        code, body = http("GET", "/ping", timeout=2)
    except OSError:
        return None
    if code == 200 and body:
        return body.get("version", "")
    try:  # pre-0.2 servers have no /ping but answer /status
        return "" if http("GET", "/status", timeout=2)[0] == 200 else None
    except OSError:
        return None


def _stop_any():
    http("POST", "/stop")  # old servers need no token; new ones get ours
    for _ in range(50):
        if server_version() is None:
            return
        time.sleep(0.1)


def ensure_server():
    v = server_version()
    if v == VERSION:
        return
    if v is not None:  # stale server from an older version of this code: replace it
        _stop_any()
    STATE.mkdir(parents=True, exist_ok=True)
    token()
    with open(LOG, "ab") as log:
        subprocess.Popen([sys.executable, str(ROOT / "figmastick.py"), "serve"],
                         stdout=log, stderr=log, stdin=subprocess.DEVNULL,
                         start_new_session=True, cwd=str(STATE))
    for _ in range(50):
        if server_version() == VERSION:
            return
        time.sleep(0.1)
    raise BridgeError("server", f"could not start the bridge server on port {PORT}, see {LOG}")


def stop_server() -> bool:
    if server_version() is None:
        return False
    _stop_any()
    return True


def status(wait: float = 3) -> dict:
    """Server/plugin status. A freshly started server gets `wait` s for the plugin to reconnect."""
    ensure_server()
    end = time.time() + wait
    while True:
        st = http("GET", "/status")[1]
        if st["plugin"] in ("connected", "paused") or time.time() > end:
            return st
        time.sleep(0.5)


def run(code: str, timeout: float = 120, label: str | None = None) -> dict:
    """Run JS in the plugin. `label` is shown to the designer in the plugin window.

    Returns {value, logs, ms, changes}; raises BridgeError.
    """
    st = status(wait=6)["plugin"]
    if st == "paused":
        raise BridgeError("paused", PAUSED_HELP)
    if st != "connected":
        raise BridgeError("not_connected", NOT_CONNECTED_HELP)
    code_, res = http("POST", "/run", {"code": code, "timeout": timeout, "label": label},
                      timeout=timeout + 15)
    if code_ == 423:
        raise BridgeError("paused", PAUSED_HELP)
    if code_ == 503:
        raise BridgeError("not_connected", NOT_CONNECTED_HELP)
    if code_ == 504:
        raise BridgeError("timeout", (res or {}).get("error", "timeout"))
    if code_ != 200:
        raise BridgeError("server", f"HTTP {code_}: {res}")
    if not res.get("ok"):
        raise BridgeError("script", str(res.get("error")), res.get("logs"))
    return {"value": res.get("value"), "logs": res.get("logs") or [], "ms": res.get("ms"),
            "changes": res.get("changes")}


# ----------------------------------------------------------------- blobs -> files
BLOB_KEYS = {"__png": "png", "__svg": "svg", "__bytes": "bin", "__file": None}
MIME = {"png": "image/png", "jpg": "image/jpeg", "svg": "image/svg+xml", "pdf": "application/pdf"}


def materialize(v, out: Path | None = None, files: list | None = None, dest: Path = OUT_DIR):
    """Replace {__png|__svg|__bytes|__file: b64, name?, ext?} blobs in a result with saved paths.

    Returns (value, files) where files = [{path, mime, data(bytes)}] in result order.
    `out` is used as the path when exactly one blob is expected; otherwise files go to `dest`
    (OUT_DIR for exports, SHOTS_DIR for screenshots that are only for checking).
    """
    files = [] if files is None else files
    if isinstance(v, list):
        return [materialize(x, out, files, dest)[0] for x in v], files
    if not isinstance(v, dict):
        return v, files
    for key, ext in BLOB_KEYS.items():
        if key in v:
            ext = ext or str(v.get("ext") or "bin").lower()
            data = base64.b64decode(v[key])
            stem = "".join(c if c.isalnum() or c in "-_" else "_" for c in str(v.get("name", "node")))[:60]
            path = Path(out).expanduser() if (out and not files) else \
                dest / f"{stem}-{int(time.time() * 1000)}{'-%d' % len(files) if files else ''}.{ext}"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            files.append({"path": str(path), "mime": MIME.get(ext, "application/octet-stream"), "data": data})
            return {"saved": str(path), "name": v.get("name"), "bytes": len(data)}, files
    return {k: materialize(x, out, files, dest)[0] for k, x in v.items()}, files


# ----------------------------------------------------------------- canned jobs
def js_tree(node_id: str | None, depth: int) -> str:
    target = f"await h.byId({json.dumps(node_id)})" if node_id else "figma.currentPage"
    return (f"const n = {target}; if (!n) throw new Error('no node ' + {json.dumps(node_id)});"
            f" return h.tree(n, {int(depth)});")


def js_export(node_id: str | None, fmt: str = "PNG", scale: float = 1, max_side: float | None = None) -> str:
    """Export a node (or the current selection) as PNG/JPG/SVG/PDF; returns a __file blob.

    max_side caps the longest output side for raster formats (used for inline screenshots).
    """
    fmt = fmt.upper()
    if fmt not in ("PNG", "JPG", "SVG", "PDF"):
        raise ValueError(f"unsupported format {fmt}")
    pick = (f"await h.byId({json.dumps(node_id)})" if node_id
            else "figma.currentPage.selection[0]")
    return f"""
const n = {pick};
if (!n) throw new Error({json.dumps(f"no node {node_id}" if node_id else "nothing selected — pass node_id or select a layer")});
if (!('exportAsync' in n)) throw new Error('node ' + n.id + ' (' + n.type + ') cannot be exported');
const fmt = {json.dumps(fmt)};
const s = {{ format: fmt }};
if (fmt === 'PNG' || fmt === 'JPG') {{
  let scale = {float(scale)};
  const maxSide = {json.dumps(max_side)};
  const side = Math.max(n.width || 1, n.height || 1);
  if (maxSide && side * scale > maxSide) scale = maxSide / side;
  s.constraint = {{ type: 'SCALE', value: scale }};
}}
const bytes = await n.exportAsync(s);
return {{ __file: figma.base64Encode(bytes), ext: fmt.toLowerCase(), name: n.name, id: n.id }};
"""


if __name__ == "__main__":
    if sys.argv[1:] == ["serve"]:
        serve()
    else:
        sys.exit("usage: figmastick.py serve   (use the `figma` CLI or mcp_server.py instead)")
