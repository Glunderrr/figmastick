#!/usr/bin/env python3
"""MCP server (stdio, JSON-RPC 2.0) for figmastick — zero dependencies.

Exposes the bridge to any MCP client (Claude Code, Claude Desktop, Cursor, ...):
  figma_status      plugin connection, open file/page
  figma_run         run Plugin API JavaScript in the open file   <- the main tool
  figma_tree        layer tree of the page or a node
  figma_screenshot  look at a node / the selection (image returned inline)
  figma_export      save a node as PNG/JPG/SVG/PDF to disk

The local job server (figmastick.py) is started automatically on first use and is shared
with the `figma` CLI. The Claude Bridge plugin must be running in Figma Desktop.
"""
from __future__ import annotations

import base64
import json
import sys
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import figmastick as fb  # noqa: E402

PROTOCOLS = ("2025-06-18", "2025-03-26", "2024-11-05")
INLINE_IMAGE_LIMIT = 3_500_000   # raw bytes; bigger images are only saved to disk
INLINE_IMAGE_MAX = 4             # images attached inline per figma_run call

INSTRUCTIONS = """\
figmastick: you write Figma Plugin API JavaScript; it runs inside Figma Desktop in the file the
user has open (via the Claude Bridge development plugin). Files themselves cannot be created —
the user opens one; pages, frames and everything inside are made by code.

A designer may be watching the plugin window: give every figma_run a short plain-language `label`.
If a tool reports 'paused', the designer paused Claude — stop and tell the user; do not retry.

Workflow: figma_status (plugin must be 'connected') -> figma_tree to look -> figma_run to change
-> figma_screenshot to verify visually. Verify every visible change from the image, not the JSON.
Each figma_run is one undo step. Before bulk/destructive edits tell the user what will change;
for big rewrites clone the page/frame first (node.clone()).

Code is an async function body; `figma` and `h` are in scope; `return` a value (nodes are
summarized to {id,name,type,x,y,w,h}). h.log(...) lines come back as logs.
Helpers `h`:
  h.hex('#RRGGBB[AA]') -> {r,g,b,a} 0..1      h.paint(hex, opacity?) -> fills array
  await h.font(family='Inter', style='Regular') -> fontName (loaded)
  await h.loadFontsOf(textNode)  — REQUIRED before editing an existing text's characters/size
  await h.text(str, {size, color, family, style, parent, x, y, name})
  h.frame({name, w, h, x, y, fill, radius, layout:'VERTICAL'|'HORIZONTAL', gap, padding, hug, parent})
  await h.byId(id)   h.find(nameOrRegExpOrFn, root?)   await h.allPages()   await h.page(name)
  h.tree(node, depth)   await h.png(node, scale)   await h.svg(node)  (temporary, for checking)
Plugin API gotchas:
- documentAccess is dynamic-page: use getNodeByIdAsync, setCurrentPageAsync, loadAllPagesAsync()
  before figma.root.findAll. Sync variants throw.
- Colors are 0..1, not 0..255. fills/strokes/effects are immutable arrays: clone, change, reassign.
- Load every font before touching text characters/fontSize/fontName.
- Auto-layout children: set layoutSizingHorizontal/Vertical = 'FILL'|'HUG'|'FIXED' AFTER appendChild.
- resize() on a hugging auto-layout frame is overridden by hugging.
- Setting vectorPaths rebases the path to its bbox and moves the node: append the vector at x=y=0
  first, then set the path.
- Radial gradient stops are fractions of the ellipse radius.
- Masks: isMask = true on the bottom layer of figma.group([...]).
- Jobs over ~2000 nodes: split into batches or raise timeout (default 120 s).
"""

TOOLS = [
    {
        "name": "figma_status",
        "description": "Bridge status: whether the Claude Bridge plugin is connected, and which Figma "
                       "file/page is open. Call first; if not connected, ask the user to open the file "
                       "in Figma Desktop and run Plugins > Development > Claude Bridge.",
        "inputSchema": {"type": "object", "properties": {}},
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "figma_run",
        "description": "Run Figma Plugin API JavaScript in the file open in Figma Desktop. `code` is "
                       "an async function body with `figma` and helper object `h` in scope; `return` "
                       "a JSON-able value (nodes are auto-summarized). One call = one undo step. "
                       "Blobs from h.png/h.svg are shown inline (PNG) and kept only until the plugin window "
                       "closes; use figma_export for files the user wants to keep. "
                       "See the server instructions for helpers and Plugin API gotchas.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "label": {"type": "string",
                          "description": "Short plain-language description of what this step does, shown "
                                         "to the designer in the plugin window, e.g. 'Create 3 pricing "
                                         "cards' or 'Recolor buttons to brand blue'. Always set it."},
                "code": {"type": "string", "description": "Async JS function body."},
                "timeout": {"type": "number", "description": "Seconds, default 120.", "default": 120},
            },
            "required": ["label", "code"],
        },
        "annotations": {"destructiveHint": True, "openWorldHint": False},
    },
    {
        "name": "figma_tree",
        "description": "Layer tree ({id,name,type,x,y,w,h,text,children}) of the current page, or of "
                       "a node by id.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "node_id": {"type": "string", "description": "Node id like '12:34'. Omit for the current page."},
                "depth": {"type": "integer", "default": 3, "minimum": 0, "maximum": 12},
            },
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "figma_screenshot",
        "description": "Render a node (or the current selection) to PNG and return the image so you "
                       "can see it. Use after every visible change. The longest side is capped by "
                       "max_side (default 1600 px). Temporary: the file is deleted when the plugin window closes.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "node_id": {"type": "string", "description": "Omit to use the current selection."},
                "scale": {"type": "number", "default": 1},
                "max_side": {"type": "number", "default": 1600},
            },
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "figma_export",
        "description": "Export a node (or the current selection) to a file: png, jpg, svg or pdf. "
                       "Returns the saved path. Default location ~/.figmastick/out/ (kept).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "node_id": {"type": "string", "description": "Omit to use the current selection."},
                "format": {"type": "string", "enum": ["png", "jpg", "svg", "pdf"], "default": "png"},
                "scale": {"type": "number", "default": 1, "description": "Raster formats only."},
                "path": {"type": "string", "description": "Output file path (optional)."},
            },
        },
        "annotations": {"readOnlyHint": True},
    },
]


# ----------------------------------------------------------------- tool bodies
def text(s: str) -> dict:
    return {"type": "text", "text": s}


def image(f: dict) -> dict:
    return {"type": "image", "data": base64.b64encode(f["data"]).decode(), "mimeType": f["mime"]}


def dumps(v) -> str:
    return json.dumps(v, ensure_ascii=False, indent=2)


def tool_status(_a: dict):
    st = fb.status()
    st.pop("events", None)
    if st["plugin"] != "connected":
        st["help"] = fb.NOT_CONNECTED_HELP
    return [text(dumps(st))]


def tool_run(a: dict):
    res = fb.run(a["code"], float(a.get("timeout") or 120), a.get("label"))
    value, files = fb.materialize(res["value"], dest=fb.SHOTS_DIR)
    out = {"value": value, "ms": res["ms"]}
    ch = {k: v for k, v in (res.get("changes") or {}).items() if k != "focus" and v}
    if ch:
        out["changes"] = ch
    if res["logs"]:
        out["logs"] = res["logs"]
    content = [text(dumps(out))]
    shown = 0
    for f in files:
        if f["mime"] == "image/png" and len(f["data"]) <= INLINE_IMAGE_LIMIT and shown < INLINE_IMAGE_MAX:
            content.append(image(f))
            shown += 1
    return content


def tool_tree(a: dict):
    res = fb.run(fb.js_tree(a.get("node_id"), int(a.get("depth", 3))), 60, "Reading layers")
    return [text(dumps(res["value"]))]


def tool_screenshot(a: dict):
    code = fb.js_export(a.get("node_id"), "PNG", float(a.get("scale") or 1), float(a.get("max_side") or 1600))
    value, files = fb.materialize(fb.run(code, 120, "Taking a screenshot")["value"], dest=fb.SHOTS_DIR)
    f = files[0]
    content = [text(f"{value.get('name')} -> {f['path']}")]
    if len(f["data"]) <= INLINE_IMAGE_LIMIT:
        content.append(image(f))
    else:
        content.append(text("Image too large to show inline; lower scale or max_side."))
    return content


def tool_export(a: dict):
    code = fb.js_export(a.get("node_id"), a.get("format") or "png", float(a.get("scale") or 1))
    fmt = (a.get("format") or "png").upper()
    value, _ = fb.materialize(fb.run(code, 180, f"Exporting {fmt}")["value"], a.get("path"))
    return [text(dumps(value))]


HANDLERS = {
    "figma_status": tool_status,
    "figma_run": tool_run,
    "figma_tree": tool_tree,
    "figma_screenshot": tool_screenshot,
    "figma_export": tool_export,
}


def call_tool(name: str, args: dict) -> dict:
    if name not in HANDLERS:
        return {"content": [text(f"unknown tool {name}")], "isError": True}
    try:
        return {"content": HANDLERS[name](args or {})}
    except fb.BridgeError as e:
        msg = f"[{e.kind}] {e}"
        if e.logs:
            msg += "\nlogs:\n" + "\n".join(map(str, e.logs))
        return {"content": [text(msg)], "isError": True}
    except Exception as e:  # bad args, IO errors...
        return {"content": [text(f"{type(e).__name__}: {e}")], "isError": True}


# ----------------------------------------------------------------- JSON-RPC loop
def handle(msg: dict):
    method, mid = msg.get("method"), msg.get("id")
    if mid is None:  # notification (initialized, cancelled, ...): nothing to answer
        return None
    p = msg.get("params") or {}
    if method == "initialize":
        want = p.get("protocolVersion")
        return {"protocolVersion": want if want in PROTOCOLS else PROTOCOLS[0],
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "figmastick", "version": fb.VERSION},
                "instructions": INSTRUCTIONS}
    if method == "ping":
        return {}
    if method == "tools/list":
        return {"tools": TOOLS}
    if method == "tools/call":
        return call_tool(p.get("name"), p.get("arguments"))
    raise LookupError(method)


def send(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except ValueError:
            send({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "parse error"}})
            continue
        try:
            result = handle(msg)
            if msg.get("id") is not None:
                send({"jsonrpc": "2.0", "id": msg["id"], "result": result})
        except LookupError as e:
            send({"jsonrpc": "2.0", "id": msg.get("id"),
                  "error": {"code": -32601, "message": f"method not found: {e}"}})
        except Exception as e:
            traceback.print_exc(file=sys.stderr)
            send({"jsonrpc": "2.0", "id": msg.get("id"), "error": {"code": -32603, "message": str(e)}})


if __name__ == "__main__":
    main()
