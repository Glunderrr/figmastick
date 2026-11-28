// Claude Bridge — main thread (has the `figma` API, no network).
// Receives jobs {id, code} from ui.html, runs the code as an async function body
// with `figma` and the helper object `h` in scope, returns a JSON-safe result.

figma.showUI(__html__, { width: 320, height: 420, title: 'Claude Bridge', themeColors: true });

function hello() {
  figma.ui.postMessage({ type: 'hello', info: { name: figma.root.name, page: figma.currentPage.name } });
}
hello();
figma.on('currentpagechange', hello);

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// ---------- helpers exposed to jobs as `h` ----------
const h = {
  logs: [],
  log(...a) { h.logs.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(safe(x, 3)))).join(' ')); },

  // '#RGB' | '#RRGGBB' | '#RRGGBBAA' -> {r,g,b,a} in 0..1
  hex(s) {
    s = String(s).replace('#', '');
    if (s.length === 3) s = s.split('').map((c) => c + c).join('');
    const n = (i) => parseInt(s.slice(i, i + 2), 16) / 255;
    return { r: n(0), g: n(2), b: n(4), a: s.length === 8 ? n(6) : 1 };
  },
  paint(hexStr, opacity) {
    const c = h.hex(hexStr);
    return [{ type: 'SOLID', color: { r: c.r, g: c.g, b: c.b }, opacity: opacity == null ? c.a : opacity }];
  },

  async font(family = 'Inter', style = 'Regular') {
    const f = { family, style };
    await figma.loadFontAsync(f);
    return f;
  },
  // Loads every font used in a text node so its characters/styles can be edited.
  async loadFontsOf(node) {
    const fonts = node.characters.length
      ? node.getRangeAllFontNames(0, node.characters.length)
      : [node.fontName];
    for (const f of fonts) await figma.loadFontAsync(f);
  },

  async text(str, o = {}) {
    const t = figma.createText();
    t.fontName = await h.font(o.family || 'Inter', o.style || 'Regular');
    t.characters = String(str);
    if (o.size) t.fontSize = o.size;
    if (o.color) t.fills = h.paint(o.color);
    if (o.name) t.name = o.name;
    if (o.x != null) t.x = o.x;
    if (o.y != null) t.y = o.y;
    (o.parent || figma.currentPage).appendChild(t);
    return t;
  },

  // Frame; pass layout:'VERTICAL'|'HORIZONTAL' for auto-layout.
  frame(o = {}) {
    const f = figma.createFrame();
    if (o.name) f.name = o.name;
    f.resize(o.w || 100, o.h || 100);
    f.x = o.x || 0; f.y = o.y || 0;
    f.fills = o.fill ? h.paint(o.fill) : [];
    if (o.radius != null) f.cornerRadius = o.radius;
    if (o.layout) {
      f.layoutMode = o.layout;
      f.itemSpacing = o.gap || 0;
      const p = o.padding == null ? 0 : o.padding;
      f.paddingTop = f.paddingBottom = f.paddingLeft = f.paddingRight = p;
      f.primaryAxisSizingMode = o.hug ? 'AUTO' : 'FIXED';
      f.counterAxisSizingMode = o.hug ? 'AUTO' : 'FIXED';
    }
    (o.parent || figma.currentPage).appendChild(f);
    return f;
  },

  async byId(id) { return figma.getNodeByIdAsync(id); },

  // name (exact string or RegExp) or predicate; root defaults to current page.
  find(q, root = figma.currentPage) {
    const pred = typeof q === 'function' ? q
      : q instanceof RegExp ? (n) => q.test(n.name)
      : (n) => n.name === q;
    return root.findAll(pred);
  },

  async allPages() { await figma.loadAllPagesAsync(); return figma.root.children; },

  // Find or create a page by name and switch to it.
  async page(name) {
    await figma.loadAllPagesAsync();
    let p = figma.root.children.find((x) => x.name === name);
    if (!p) { p = figma.createPage(); p.name = name; }
    await figma.setCurrentPageAsync(p);
    return p;
  },

  tree(node = figma.currentPage, depth = 3) { return summary(node, depth); },

  // PNG of a node -> the CLI saves it to disk and prints the path.
  async png(node, scale = 1) {
    const bytes = await node.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: scale } });
    return { __png: figma.base64Encode(bytes), name: node.name };
  },
  async svg(node) {
    const bytes = await node.exportAsync({ format: 'SVG' });
    return { __svg: figma.base64Encode(bytes), name: node.name };
  },
};

// ---------- serialization ----------
function isNode(x) { return x && typeof x === 'object' && typeof x.id === 'string' && 'type' in x && 'removed' in x; }

function summary(n, depth) {
  const s = { id: n.id, name: n.name, type: n.type };
  if ('x' in n) { s.x = Math.round(n.x); s.y = Math.round(n.y); }
  if ('width' in n) { s.w = Math.round(n.width); s.h = Math.round(n.height); }
  if (n.type === 'TEXT') s.text = n.characters.slice(0, 120);
  if ('children' in n) {
    if (depth > 0) s.children = n.children.map((c) => summary(c, depth - 1));
    else s.childCount = n.children.length;
  }
  return s;
}

function safe(v, depth = 6) {
  if (v == null || typeof v !== 'object') return typeof v === 'function' ? '[function]' : v;
  if (isNode(v)) return summary(v, 0);
  if (v instanceof Uint8Array) return { __bytes: figma.base64Encode(v) };
  if (depth <= 0) return '[…]';
  if (Array.isArray(v)) return v.map((x) => safe(x, depth - 1));
  const o = {};
  for (const k of Object.keys(v)) o[k] = safe(v[k], depth - 1);
  return o;
}

// ---------- job runner ----------
function remote(msg) { figma.ui.postMessage({ type: 'log', msg: String(msg) }); }

// Self-check once at start: can this sandbox compile code at runtime?
try {
  const probe = new AsyncFunction('return 2 + 2');
  probe().then((v) => remote('eval ok (' + v + ')'), (e) => remote('eval run failed: ' + e));
} catch (e) {
  remote('eval BLOCKED: ' + e);
}

// ---------- change tracking (what a job did, for the designer-facing window) ----------
// nodechange is per page under dynamic-page access; attach to every page a job visits.
let tracking = null; // { created:Set, edited:Set, deleted:Set } while a job runs
const watched = new Set();
function onNodeChange(e) {
  if (!tracking) return;
  for (const c of e.nodeChanges) {
    if (c.type === 'CREATE') tracking.created.add(c.id);
    else if (c.type === 'DELETE') { tracking.deleted.add(c.id); tracking.created.delete(c.id); }
    else if (!tracking.created.has(c.id)) tracking.edited.add(c.id);
  }
}
function watch(page) {
  if (watched.has(page.id)) return;
  try { page.on('nodechange', onNodeChange); watched.add(page.id); } catch (e) { /* older API */ }
}
watch(figma.currentPage);
figma.on('currentpagechange', () => watch(figma.currentPage));

async function focus(ids) {
  const nodes = [];
  for (const id of ids.slice(0, 500)) {
    const n = await figma.getNodeByIdAsync(id);
    if (n && !n.removed && n.type !== 'PAGE' && n.type !== 'DOCUMENT') nodes.push(n);
  }
  if (!nodes.length) { figma.notify('Those layers no longer exist'); return; }
  let page = nodes[0].parent;
  while (page && page.type !== 'PAGE') page = page.parent;
  if (page && page !== figma.currentPage) await figma.setCurrentPageAsync(page);
  const here = nodes.filter((n) => { let p = n.parent; while (p && p.type !== 'PAGE') p = p.parent; return p === figma.currentPage; });
  // select only top-most nodes so the selection is clean
  const set = new Set(here.map((n) => n.id));
  const top = here.filter((n) => { let p = n.parent; while (p && p.type !== 'PAGE') { if (set.has(p.id)) return false; p = p.parent; } return true; });
  figma.currentPage.selection = top;
  figma.viewport.scrollAndZoomIntoView(top);
}

figma.ui.onmessage = async (m) => {
  if (m.type === 'focus') return focus(m.ids || []);
  if (m.type !== 'job') return;
  const { id, code } = m.job;
  figma.ui.postMessage({ type: 'ack', id });
  h.logs = [];
  const t0 = Date.now();
  tracking = { created: new Set(), edited: new Set(), deleted: new Set() };
  const changes = async () => {
    await new Promise((r) => setTimeout(r, 30)); // nodechange is delivered asynchronously
    const t = tracking; tracking = null;
    const focusIds = [...t.created].concat([...t.edited]).slice(0, 500);
    return { created: t.created.size, edited: t.edited.size, deleted: t.deleted.size, focus: focusIds };
  };
  try {
    const fn = new AsyncFunction('figma', 'h', code);
    const value = await fn(figma, h);
    figma.commitUndo(); // one Cmd+Z undoes the whole job
    const ch = await changes();
    figma.ui.postMessage({ type: 'result', id, ok: true, value: safe(value), logs: h.logs, ms: Date.now() - t0, changes: ch });
  } catch (e) {
    const ch = await changes();
    figma.ui.postMessage({
      type: 'result', id, ok: false,
      error: String(e && e.stack ? e.stack : e), logs: h.logs, ms: Date.now() - t0, changes: ch,
    });
  }
};
