// "Lunaria" — 10 mobile screens (390x844) about the Moon and its cycle.
// WIPES THE WHOLE FILE first (all pages), then builds on one page "Lunaria".
// Data: mock "today" = Thu 19 Nov 2026 (waxing gibbous 76 %, age 10.0 d);
// phases from the mean synodic month (new Nov 9, FQ Nov 17, full Nov 24, LQ Dec 2).

// ------------------------------------------------------------- wipe
await figma.loadAllPagesAsync();
const keep = figma.root.children[0];
await figma.setCurrentPageAsync(keep);
for (const p of [...figma.root.children]) if (p !== keep) p.remove();
for (const n of [...keep.children]) n.remove();
keep.name = 'Lunaria';
keep.backgrounds = h.paint('#05070F');

// ------------------------------------------------------------- tokens
const C = {
  bgTop: '#151D3A', bgBot: '#060913', surface: '#141C34', surface2: '#1C2646', line: '#28345A',
  ink: '#EEF1FA', muted: '#A1ABC8', dim: '#66729A', accent: '#F1D58C', accentInk: '#1A1404',
  blue: '#7EA6FF', teal: '#6FD3C1', red: '#E0785A', earth: '#3D7BE0',
};
const P = 29.530588853;
for (const s of ['Regular', 'Medium', 'Semi Bold', 'Bold']) await figma.loadFontAsync({ family: 'Inter', style: s });
let SERIF = { family: 'DM Serif Display', style: 'Regular' };
try { await figma.loadFontAsync(SERIF); } catch (e) { SERIF = { family: 'Inter', style: 'Bold' }; }

const FILLW = new Set(), GROW = new Set();
const col = (x, a = 1) => { const k = h.hex(x); return { r: k.r, g: k.g, b: k.b, a }; };
const rgb = (x) => { const k = h.hex(x); return { r: k.r, g: k.g, b: k.b }; };
const stops = (...s) => s.map(([position, hex, a]) => ({ position, color: col(hex, a == null ? 1 : a) }));
const radial = (cx, cy, sc, st) => ({ type: 'GRADIENT_RADIAL',
  gradientTransform: [[sc, 0, 0.5 - sc * cx], [0, sc, 0.5 - sc * cy]], gradientStops: st });
const vlinear = (st) => ({ type: 'GRADIENT_LINEAR', gradientTransform: [[0, 1, 0], [-1, 0, 1]], gradientStops: st });
const blur = (r) => ({ type: 'LAYER_BLUR', radius: r, visible: true });
const inner = (x, y, r, c) => ({ type: 'INNER_SHADOW', color: c, offset: { x, y }, radius: r, spread: 0, visible: true, blendMode: 'NORMAL' });
const drop = (x, y, r, c) => ({ type: 'DROP_SHADOW', color: c, offset: { x, y }, radius: r, spread: 0, visible: true, blendMode: 'NORMAL' });

function T(str, o = {}) {
  const t = figma.createText();
  t.fontName = o.serif ? SERIF : { family: 'Inter', style: o.w || 'Regular' };
  t.characters = String(str);
  t.fontSize = o.size || 14;
  t.fills = h.paint(o.color || C.ink, o.opacity);
  if (o.lh) t.lineHeight = { unit: 'PIXELS', value: o.lh };
  if (o.ls != null) t.letterSpacing = { unit: 'PERCENT', value: o.ls };
  if (o.align) t.textAlignHorizontal = o.align;
  if (o.upper) t.textCase = 'UPPER';
  if (o.fill) FILLW.add(t.id);
  if (o.name) t.name = o.name;
  return t;
}
function F(name, o = {}) {
  const f = figma.createFrame();
  f.name = name;
  f.layoutMode = o.dir || 'VERTICAL';
  f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'AUTO';
  f.itemSpacing = o.gap || 0;
  const px = o.px != null ? o.px : (o.pad || 0), py = o.py != null ? o.py : (o.pad || 0);
  f.paddingLeft = f.paddingRight = px; f.paddingTop = f.paddingBottom = py;
  f.fills = o.bg ? (typeof o.bg === 'string' ? h.paint(o.bg) : o.bg) : [];
  f.clipsContent = false;
  if (o.radius) f.cornerRadius = o.radius;
  if (o.stroke) { f.strokes = h.paint(o.stroke); f.strokeWeight = 1; f.strokeAlign = 'INSIDE'; }
  if (o.align) f.counterAxisAlignItems = o.align;
  if (o.justify) f.primaryAxisAlignItems = o.justify;
  const hz = f.layoutMode === 'HORIZONTAL';
  if (o.w || o.h) {
    f.resize(o.w || 100, o.h || 100);
    if (o.w) hz ? (f.primaryAxisSizingMode = 'FIXED') : (f.counterAxisSizingMode = 'FIXED');
    if (o.h) hz ? (f.counterAxisSizingMode = 'FIXED') : (f.primaryAxisSizingMode = 'FIXED');
  }
  if (o.fill) FILLW.add(f.id);
  if (o.grow) GROW.add(f.id);
  return f;
}
function add(parent, ...kids) {
  for (const k of kids.flat()) {
    if (!k) continue;
    parent.appendChild(k);
    if (FILLW.has(k.id)) { k.layoutSizingHorizontal = 'FILL'; if (k.type === 'TEXT') k.textAutoResize = 'HEIGHT'; }
    if (GROW.has(k.id)) k.layoutGrow = 1;
  }
  return parent;
}
function box(name, w, hh) { const f = figma.createFrame(); f.name = name; f.resize(w, hh); f.fills = []; f.clipsContent = false; return f; }
function ell(parent, name, w, hh, x, y, fills, effects) {
  const e = figma.createEllipse(); e.name = name; e.resize(w, hh); e.x = x; e.y = y;
  e.fills = fills; if (effects) e.effects = effects; parent.appendChild(e); return e;
}
function rect(w, hh, color, r = 0, name = 'Rect') {
  const x = figma.createRectangle(); x.name = name; x.resize(w, hh); x.fills = h.paint(color); x.cornerRadius = r; return x;
}
// vector at parent's (0,0) so Figma's bbox normalisation keeps absolute coordinates
function vec(parent, name, d, o = {}) {
  const v = figma.createVector(); v.name = name; parent.appendChild(v); v.x = 0; v.y = 0;
  v.vectorPaths = [{ windingRule: o.open ? 'NONE' : 'NONZERO', data: d }];
  v.fills = o.fill ? (typeof o.fill === 'string' ? h.paint(o.fill) : o.fill) : [];
  if (o.stroke) { v.strokes = h.paint(o.stroke, o.strokeOpacity); v.strokeWeight = o.sw || 2; v.strokeCap = 'ROUND'; v.strokeJoin = 'ROUND'; }
  if (o.dash) v.dashPattern = o.dash;
  return v;
}
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// chevron made of two rounded bars; dir = -1 left, +1 right
function chevron(parent, cx, cy, dir, color, size = 10) {
  for (const sgn of [1, -1]) {
    const b = rect(size, 2.2, color, 1.1, 'Chevron'); parent.appendChild(b);
    const ang = (dir < 0 ? sgn * 45 : 180 + sgn * 45) * Math.PI / 180;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    b.relativeTransform = [[cos, sin, cx - sin * 1.1], [-sin, cos, cy - cos * 1.1]];
  }
}
function roundBtn(name, dir) {
  const b = box(name, 40, 40); b.cornerRadius = 20; b.fills = h.paint(C.surface2);
  b.strokes = h.paint(C.line); b.strokeWeight = 1;
  chevron(b, dir < 0 ? 16 : 24, 20, dir, C.ink);
  return b;
}

// ------------------------------------------------------------- the Moon
// k = illuminated fraction 0..1; waxing = lit on the right (northern hemisphere view)
function phasePath(d, k, waxing) {
  const r = d / 2, cx = r, cy = r, K = 0.5523, s = waxing ? 1 : -1;
  const a = s * r, t = s * r * (1 - 2 * k);
  const f = (n) => n.toFixed(2);
  return `M ${f(cx)} ${f(cy - r)} C ${f(cx + a * K)} ${f(cy - r)} ${f(cx + a)} ${f(cy - r * K)} ${f(cx + a)} ${f(cy)} ` +
    `C ${f(cx + a)} ${f(cy + r * K)} ${f(cx + a * K)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} ` +
    `C ${f(cx + t * K)} ${f(cy + r)} ${f(cx + t)} ${f(cy + r * K)} ${f(cx + t)} ${f(cy)} ` +
    `C ${f(cx + t)} ${f(cy - r * K)} ${f(cx + t * K)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} Z`;
}
const MARIA = [ // [cx, cy, w, h] as fractions of the disk
  [0.33, 0.30, 0.26, 0.22], [0.57, 0.31, 0.15, 0.15], [0.66, 0.46, 0.19, 0.16], [0.22, 0.52, 0.22, 0.36],
  [0.83, 0.38, 0.10, 0.10], [0.73, 0.62, 0.11, 0.15], [0.42, 0.67, 0.15, 0.11], [0.52, 0.45, 0.09, 0.08],
];
function moon(d, k, waxing, o = {}) {
  const m = box(o.name || 'Moon', d, d);
  if (o.glow) ell(m, 'Glow', d * 1.9, d * 1.9, -d * 0.45, -d * 0.45,
    [radial(0.5, 0.5, 1, stops([0, C.accent, 0.32], [0.5, C.accent, 0.14], [0.75, C.accent, 0.05], [1, C.accent, 0]))]);
  const dark = ell(m, 'Dark side', d, d, 0, 0, [radial(0.4, 0.35, 0.8, stops([0, '#2B3556'], [1, '#161D33']))],
    d > 60 ? [inner(0, 0, d * 0.08, col('#000000', 0.5))] : null);
  if (k <= 0.005) { dark.strokes = h.paint(C.dim, 0.6); dark.strokeWeight = Math.max(1, d / 40); return m; }
  if (d < 60) {
    vec(m, 'Lit', phasePath(d, k, waxing), { fill: [radial(0.45, 0.4, 0.7, stops([0, '#FBF7EA'], [1, '#D6CFBC']))] });
    return m;
  }
  const mask = vec(m, 'Phase mask', phasePath(d, k, waxing), { fill: '#000000' }); mask.isMask = true;
  if (k < 0.995) mask.effects = [blur(d * 0.02)];
  const lit = ell(m, 'Lit disk', d, d, 0, 0, [radial(0.42, 0.38, 0.62, stops([0, '#FFFCF1'], [0.55, '#E4DECB'], [1, '#B5AD98']))],
    [inner(0, 0, d * 0.14, col('#5E5848', 0.55))]);
  const parts = [mask, lit];
  for (const [x, y, w, hh] of MARIA) parts.push(ell(m, 'Mare', d * w, d * hh, d * (x - w / 2), d * (y - hh / 2),
    [{ type: 'SOLID', color: rgb('#8F8979'), opacity: 0.38 }], [blur(d * 0.035)]));
  const R = rng(Math.round(d * 7 + k * 100));
  for (let i = 0; i < (d > 150 ? 14 : 7); i++) {
    const cd = d * (0.012 + R() * 0.03), ang = R() * Math.PI * 2, rad = R() * d * 0.42;
    parts.push(ell(m, 'Crater', cd, cd, d / 2 + Math.cos(ang) * rad - cd / 2, d / 2 + Math.sin(ang) * rad - cd / 2,
      [{ type: 'SOLID', color: rgb('#FFFFFF'), opacity: 0.12 }], [inner(cd * 0.1, cd * 0.12, cd * 0.15, col('#6E6857', 0.35))]));
  }
  parts.push(ell(m, 'Tycho', d * 0.05, d * 0.05, d * 0.42, d * 0.82, [{ type: 'SOLID', color: rgb('#FFFFFF'), opacity: 0.6 }], [blur(d * 0.01)]));
  if (d > 100) for (let i = 0; i < 6; i++) {
    const ray = figma.createRectangle(); ray.name = 'Tycho ray'; ray.resize(d * 0.32, d * 0.012); m.appendChild(ray);
    ray.fills = [{ type: 'SOLID', color: rgb('#FFFFFF'), opacity: 0.06 }]; ray.effects = [blur(d * 0.01)];
    const ang = (i * 60 + 20) * Math.PI / 180, cx0 = d * 0.445, cy0 = d * 0.845, cos = Math.cos(ang), sin = Math.sin(ang);
    ray.relativeTransform = [[cos, sin, cx0], [-sin, cos, cy0]]; parts.push(ray);
  }
  const g = figma.group(parts, m); g.name = 'Lit side';
  return m;
}
const phaseAt = (day) => { const age = ((day - 9.9) % P + P) % P; return { age, k: (1 - Math.cos(2 * Math.PI * age / P)) / 2, waxing: age < P / 2 }; };

// ------------------------------------------------------------- chrome
const SKY = vlinear(stops([0, C.bgTop], [1, C.bgBot]));
function stars(parent, seed, n, hMax = 844) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const s = 1 + R() * 1.8;
    ell(parent, 'Star', s, s, R() * 390, R() * hMax, [{ type: 'SOLID', color: rgb('#FFFFFF'), opacity: 0.25 + R() * 0.6 }]);
  }
}
function statusBar() {
  const sb = F('Status bar', { dir: 'HORIZONTAL', w: 390, h: 47, px: 28, justify: 'SPACE_BETWEEN', align: 'CENTER' });
  const icons = F('Icons', { dir: 'HORIZONTAL', gap: 5, align: 'CENTER' });
  const bars = F('Signal', { dir: 'HORIZONTAL', gap: 2, align: 'MAX' });
  [5, 7, 9, 11].forEach((hh) => add(bars, rect(3, hh, '#FFFFFF', 1, 'Bar')));
  const batt = F('Battery', { dir: 'HORIZONTAL', w: 25, h: 12, pad: 2, radius: 3, stroke: '#FFFFFF' });
  add(batt, rect(17, 8, '#FFFFFF', 1.5, 'Level'));
  add(icons, bars, batt);
  add(sb, T('9:41', { size: 16, w: 'Semi Bold', color: '#FFFFFF' }), icons);
  return sb;
}
function tabIcon(i, color) {
  const b = box('Icon', 24, 24);
  if (i === 0) { const m = moon(22, 0.76, true, { name: 'Moon icon' }); b.appendChild(m); m.x = 1; m.y = 1;
    if (color !== C.accent) m.opacity = 0.55; }
  if (i === 1) { const r = rect(20, 18, color, 4, 'Cal'); r.fills = []; r.strokes = h.paint(color); r.strokeWeight = 2; b.appendChild(r); r.x = 2; r.y = 4;
    const top = rect(20, 5, color, 0, 'Cal top'); top.topLeftRadius = top.topRightRadius = 4; b.appendChild(top); top.x = 2; top.y = 4; }
  if (i === 2) { const r = ell(b, 'Ring', 20, 20, 2, 2, []); r.strokes = h.paint(color); r.strokeWeight = 2; ell(b, 'Dot', 8, 8, 8, 8, h.paint(color)); }
  if (i === 3) { const r = ell(b, 'Orbit', 20, 20, 2, 2, []); r.strokes = h.paint(color); r.strokeWeight = 2; r.dashPattern = [3, 3];
    ell(b, 'Body', 8, 8, 8, 8, h.paint(color)); ell(b, 'Sat', 6, 6, 17, 3, h.paint(color)); }
  return b;
}
function tabBar(active) {
  const bar = F('Tab bar', { dir: 'HORIZONTAL', w: 390, h: 84, bg: '#0C1226', py: 10, px: 12, stroke: C.line });
  bar.strokeTopWeight = 1; bar.strokeBottomWeight = bar.strokeLeftWeight = bar.strokeRightWeight = 0;
  ['Tonight', 'Calendar', 'Events', 'Learn'].forEach((label, i) => {
    const on = i === active, c = on ? C.accent : C.dim;
    const it = F(label, { gap: 5, align: 'CENTER', fill: true });
    add(it, tabIcon(i, c), T(label, { size: 11, w: on ? 'Semi Bold' : 'Medium', color: on ? C.accent : C.dim }));
    add(bar, it);
  });
  return bar;
}
function button(label, o = {}) {
  const b = F(label + ' button', { dir: 'HORIZONTAL', h: 56, w: 100, radius: 18, justify: 'CENTER', align: 'CENTER',
    bg: o.ghost ? null : C.accent, stroke: o.outline ? C.line : null, fill: true });
  add(b, T(label, { size: 16, w: 'Semi Bold', color: o.ghost ? C.accent : C.accentInk }));
  return b;
}
function chip(label, on) {
  const c = F('Chip ' + label, { dir: 'HORIZONTAL', px: 14, py: 8, radius: 16, bg: on ? C.accent : C.surface, stroke: on ? null : C.line });
  add(c, T(label, { size: 13, w: 'Medium', color: on ? C.accentInk : C.muted }));
  return c;
}
function toggle(on) {
  const t = box(on ? 'Toggle on' : 'Toggle off', 46, 28); t.cornerRadius = 14; t.fills = h.paint(on ? C.accent : C.surface2);
  if (!on) { t.strokes = h.paint(C.line); t.strokeWeight = 1; }
  ell(t, 'Knob', 22, 22, on ? 21 : 3, 3, h.paint(on ? C.accentInk : C.muted)); return t;
}
function card(name, o = {}) { return F(name, { gap: o.gap != null ? o.gap : 12, pad: o.pad != null ? o.pad : 16, radius: o.radius || 22, bg: o.bg || C.surface, stroke: C.line, fill: true, dir: o.dir, align: o.align, justify: o.justify }); }
function kv(label, value, o = {}) {
  const row = F(label, { dir: 'HORIZONTAL', align: 'CENTER', fill: true, gap: 10, py: o.py || 0 });
  add(row, T(label, { size: 15, color: C.muted, fill: true }), T(value, { size: 15, w: 'Semi Bold', color: o.color || C.ink }));
  return row;
}
function stat(label, value, o = {}) {
  const t = F(label, { gap: 4, pad: 14, radius: 18, bg: C.surface, stroke: C.line, fill: true });
  add(t, T(label, { size: 12, w: 'Medium', color: o.color || C.muted }), T(value, { size: o.size || 17, w: 'Semi Bold' }));
  if (o.sub) add(t, T(o.sub, { size: 11, color: C.dim }));
  return t;
}
function screen(name, i, o = {}) {
  const s = F(name, { w: 390, h: 844, bg: [SKY] });
  s.clipsContent = true;
  s.x = (i % 5) * 470; s.y = Math.floor(i / 5) * 960;
  if (o.stars) { const st = box('Stars', 390, 844); add(s, st); st.layoutPositioning = 'ABSOLUTE'; st.x = 0; st.y = 0; stars(st, i * 31 + 7, o.stars, o.starH || 844); }
  add(s, statusBar());
  return s;
}
function pinBottom(s, node) { add(s, node); node.layoutPositioning = 'ABSOLUTE'; node.x = 0; node.y = 844 - node.height; }
function body(o = {}) { return F('Body', { gap: o.gap || 18, px: 20, py: o.py != null ? o.py : 8, fill: true }); }
function header(title, o = {}) {
  const hd = F('Header', { dir: 'HORIZONTAL', align: 'CENTER', gap: 12, fill: true });
  if (o.back) add(hd, roundBtn('Back', -1));
  const tx = F('Titles', { gap: 2, fill: true });
  if (o.kicker) add(tx, T(o.kicker, { size: 12, w: 'Semi Bold', color: C.accent, upper: true, ls: 8 }));
  add(tx, T(title, { size: o.size || 30, serif: true, fill: true, lh: (o.size || 30) * 1.15 }));
  add(hd, tx);
  if (o.right) add(hd, o.right);
  return hd;
}
const out = [];

// ============================================================= 01 Welcome
{
  const s = screen('01 Welcome', 0, { stars: 90 });
  const b = F('Body', { gap: 0, px: 28, fill: true, align: 'CENTER' });
  const hero = box('Hero', 334, 380);
  const m = moon(240, 0.76, true, { glow: true, name: 'Hero moon' }); hero.appendChild(m); m.x = 47; m.y = 60;
  const copy = F('Copy', { gap: 14, fill: true });
  add(copy,
    T('Lunaria', { size: 52, serif: true, fill: true, lh: 56 }),
    T('Know tonight\'s Moon at a glance — its phase, when it rises and sets, and every full moon, eclipse and supermoon ahead.',
      { size: 16, color: C.muted, lh: 24, fill: true }));
  const dots = F('Pager', { dir: 'HORIZONTAL', gap: 6, align: 'CENTER', fill: true });
  add(dots, rect(22, 6, C.accent, 3, 'Dot active'), rect(6, 6, C.line, 3, 'Dot'), rect(6, 6, C.line, 3, 'Dot'));
  const actions = F('Actions', { gap: 6, fill: true });
  add(actions, button('Get started'), button('I already use Lunaria', { ghost: true }));
  const sp = (hh) => box('Spacer', 10, hh);
  add(b, hero, copy, sp(26), dots, sp(26), actions);
  add(s, b);
  out.push(s);
}

// ============================================================= 02 Location
{
  const s = screen('02 Location', 1, { stars: 30, starH: 200 });
  const b = body({ gap: 20 });
  add(b, header('Where are you watching from?', { kicker: 'Step 2 of 3', size: 30 }));
  add(b, T('Moonrise and moonset depend on your place on Earth. Lunaria uses it only on this device.', { size: 15, color: C.muted, lh: 22, fill: true }));
  const search = F('Search', { dir: 'HORIZONTAL', h: 52, w: 100, px: 16, gap: 12, radius: 16, bg: C.surface, stroke: C.accent, align: 'CENTER', fill: true });
  const lens = box('Search icon', 18, 18); const lr = ell(lens, 'Lens', 13, 13, 0, 0, []); lr.strokes = h.paint(C.muted); lr.strokeWeight = 2;
  const lh_ = rect(6, 2, C.muted, 1, 'Handle'); lens.appendChild(lh_); lh_.rotation = -45; lh_.x = 11; lh_.y = 12;
  add(search, lens, T('Kyiv', { size: 16, color: C.ink }), rect(1.5, 20, C.accent, 1, 'Caret'));
  add(b, search);
  const list = card('Suggestions', { pad: 6, gap: 0 });
  [['Kyiv', 'Ukraine · 50.45° N, 30.52° E', true], ['Kyiv Oblast', 'Ukraine · 50.05° N, 30.77° E', false],
   ['Kyivska St, Lviv', 'Ukraine · 49.84° N, 24.03° E', false]].forEach(([n, sub, sel], i) => {
    const row = F(n, { dir: 'HORIZONTAL', gap: 12, px: 12, py: 12, radius: 16, align: 'CENTER', fill: true, bg: sel ? C.surface2 : null });
    const pin = box('Pin', 36, 36); pin.cornerRadius = 12; pin.fills = h.paint(sel ? C.accent : C.surface2, sel ? 0.18 : 1);
    ell(pin, 'Pin dot', 12, 12, 12, 12, h.paint(sel ? C.accent : C.dim));
    const tx = F('Text', { gap: 2, fill: true });
    add(tx, T(n, { size: 15, w: 'Semi Bold', fill: true }), T(sub, { size: 12, color: C.muted, fill: true }));
    const chk = box('Check', 22, 22); chk.cornerRadius = 11;
    if (sel) { chk.fills = h.paint(C.accent); ell(chk, 'Tick', 8, 8, 7, 7, h.paint(C.accentInk)); } else { chk.strokes = h.paint(C.line); chk.strokeWeight = 1.5; }
    add(row, pin, tx, chk); add(list, row);
  });
  add(b, list);
  const hemi = F('Hemisphere', { gap: 10, fill: true });
  const seg = F('Segmented', { dir: 'HORIZONTAL', pad: 4, radius: 16, bg: C.surface, stroke: C.line, fill: true });
  [['Northern', true], ['Southern', false]].forEach(([l, on]) => {
    const o = F(l, { dir: 'HORIZONTAL', h: 40, w: 100, radius: 12, justify: 'CENTER', align: 'CENTER', bg: on ? C.surface2 : null, fill: true });
    add(o, T(l, { size: 14, w: on ? 'Semi Bold' : 'Medium', color: on ? C.ink : C.muted })); add(seg, o);
  });
  add(hemi, T('Hemisphere', { size: 13, w: 'Semi Bold', color: C.muted, upper: true, ls: 6 }), seg,
    T('The lit side faces right while waxing in the north, left in the south.', { size: 12, color: C.dim, fill: true, lh: 17 }));
  add(b, hemi, box('Spacer', 10, 40), button('Continue'));
  add(s, b);
  out.push(s);
}

// ============================================================= 03 Tonight
{
  const s = screen('03 Tonight', 2, { stars: 60, starH: 420 });
  const b = body({ gap: 18 });
  const gear = box('Settings', 40, 40); gear.cornerRadius = 20; gear.fills = h.paint(C.surface2); gear.strokes = h.paint(C.line); gear.strokeWeight = 1;
  const gr = ell(gear, 'Gear ring', 16, 16, 12, 12, []); gr.strokes = h.paint(C.ink); gr.strokeWeight = 2.5; gr.dashPattern = [3, 2];
  ell(gear, 'Gear hub', 6, 6, 17, 17, h.paint(C.ink));
  add(b, header('Tonight', { kicker: 'Thu, 19 November · Kyiv', right: gear }));
  const hero = F('Hero', { gap: 14, align: 'CENTER', fill: true });
  const mb = box('Moon box', 350, 240); const m = moon(210, 0.76, true, { glow: true }); mb.appendChild(m); m.x = 70; m.y = 15;
  add(hero, mb, T('Waxing Gibbous', { size: 30, serif: true }),
    T('76% illuminated  ·  10.0 days old', { size: 15, color: C.muted }));
  add(b, hero);
  const stats = F('Stats', { dir: 'HORIZONTAL', gap: 10, fill: true });
  add(stats, stat('Moonrise', '13:42', { sub: 'ENE · 68°', color: C.accent }), stat('Moonset', '03:18', { sub: 'WNW · 292°', color: C.blue }),
    stat('Distance', '392 110', { sub: 'km', color: C.teal }));
  add(b, stats);
  const next = card('Next full moon', { gap: 12 });
  const top = F('Top', { dir: 'HORIZONTAL', align: 'CENTER', fill: true, gap: 12 });
  const tt = F('Text', { gap: 2, fill: true });
  add(tt, T('Full Moon in 5 days', { size: 17, w: 'Semi Bold', fill: true }), T('Tue, 24 Nov · 18:20 · Beaver Moon', { size: 13, color: C.muted, fill: true }));
  add(top, tt, moon(40, 1, true));
  const track = F('Cycle track', { dir: 'HORIZONTAL', h: 6, w: 100, radius: 3, fill: true }); track.fills = h.paint('#FFFFFF', 0.1);
  add(track, rect(Math.round(310 * 10 / P), 6, C.accent, 3, 'Elapsed'));
  const ticks = F('Ticks', { dir: 'HORIZONTAL', justify: 'SPACE_BETWEEN', fill: true });
  ['New', 'First Q', 'Full', 'Last Q', 'New'].forEach((l) => add(ticks, T(l, { size: 11, color: C.dim })));
  add(next, top, track, ticks);
  add(b, next);
  add(s, b);
  pinBottom(s, tabBar(0));
  out.push(s);
}

// ============================================================= 04 Calendar
{
  const s = screen('04 Calendar', 3);
  const b = body({ gap: 16 });
  const nav = F('Month nav', { dir: 'HORIZONTAL', gap: 8 });
  add(nav, roundBtn('Prev', -1), roundBtn('Next', 1));
  add(b, header('November', { kicker: '2026', right: nav }));
  const wd = F('Weekdays', { dir: 'HORIZONTAL', fill: true });
  ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((d) => { const c = F(d, { dir: 'HORIZONTAL', justify: 'CENTER', fill: true }); add(c, T(d, { size: 12, w: 'Semi Bold', color: C.dim })); add(wd, c); });
  const grid = F('Grid', { gap: 6, fill: true });
  let day = 1 - 6; // Nov 1 2026 is a Sunday
  for (let r = 0; r < 6; r++) {
    const row = F('Week', { dir: 'HORIZONTAL', gap: 4, fill: true });
    for (let c = 0; c < 7; c++, day++) {
      const valid = day >= 1 && day <= 30;
      const today = day === 19, key = day === 9 || day === 24;
      const cell = F(valid ? 'Day ' + day : 'Empty', { gap: 5, py: 7, radius: 14, align: 'CENTER', fill: true,
        bg: today ? C.surface2 : null, stroke: today ? C.accent : null });
      if (valid) {
        const ph = phaseAt(day);
        add(cell, T(String(day), { size: 12, w: today || key ? 'Bold' : 'Medium', color: today ? C.accent : key ? C.ink : C.muted }),
          moon(24, ph.k, ph.waxing));
      } else add(cell, box('Blank', 24, 41));
      add(row, cell);
    }
    add(grid, row);
  }
  add(b, wd, grid);
  const legend = card('Key phases', { gap: 10, pad: 14 });
  [['New Moon', 'Mon, 9 Nov', 0, true], ['First Quarter', 'Tue, 17 Nov', 0.5, true], ['Full Moon', 'Tue, 24 Nov', 1, true], ['Last Quarter', 'Wed, 2 Dec', 0.5, false]]
    .forEach(([n, d, k, wx]) => {
      const row = F(n, { dir: 'HORIZONTAL', gap: 12, align: 'CENTER', fill: true });
      add(row, moon(20, k, wx), T(n, { size: 14, w: 'Medium', fill: true }), T(d, { size: 13, color: C.muted }));
      add(legend, row);
    });
  add(b, legend);
  add(s, b);
  pinBottom(s, tabBar(1));
  out.push(s);
}

// ============================================================= 05 Day detail
{
  const s = screen('05 Day detail', 4, { stars: 40, starH: 300 });
  const b = body({ gap: 16 });
  add(b, header('Tuesday, 24 November', { back: true, size: 24 }));
  const hero = F('Hero', { dir: 'HORIZONTAL', gap: 18, align: 'CENTER', fill: true });
  const mb = box('Moon box', 130, 130); const m = moon(130, 1, true, { glow: true }); mb.appendChild(m);
  const tx = F('Text', { gap: 6, fill: true });
  add(tx, T('Full Moon', { size: 28, serif: true, fill: true }), T('Beaver Moon', { size: 14, w: 'Semi Bold', color: C.accent }),
    T('100% illuminated\n15.0 days old', { size: 14, color: C.muted, lh: 20, fill: true }));
  add(hero, mb, tx);
  add(b, hero);
  const times = card('Times', { gap: 12 });
  add(times, kv('Moonrise', '16:05'), kv('Highest · 61°', '23:58'), kv('Moonset', '07:41 +1'), kv('Exact full moon', '18:20', { color: C.accent }));
  add(b, times);
  // illumination over the month
  const chart = card('Illumination chart', { gap: 10 });
  add(chart, T('Illumination in November', { size: 14, w: 'Semi Bold' }));
  const W = 316, H = 96, plot = box('Plot', W, H + 18);
  const pts = []; for (let d = 1; d <= 30; d++) pts.push([(d - 1) / 29 * W, H - phaseAt(d).k * (H - 8) - 4]);
  const line = pts.map(([x, y], i) => (i ? 'L ' : 'M ') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
  vec(plot, 'Area', line + ` L ${W} ${H} L 0 ${H} Z`, { fill: [vlinear(stops([0, C.accent, 0.35], [1, C.accent, 0]))] });
  vec(plot, 'Line', line, { stroke: C.accent, sw: 2.5, open: true });
  const [mx, my] = pts[23];
  ell(plot, 'Marker halo', 18, 18, mx - 9, my - 9, h.paint(C.accent, 0.25));
  ell(plot, 'Marker', 9, 9, mx - 4.5, my - 4.5, h.paint(C.accent));
  [[0, '1'], [8 / 29, '9'], [16 / 29, '17'], [23 / 29, '24'], [1, '30']].forEach(([f, l]) => {
    const t = T(l, { size: 10, color: C.dim }); plot.appendChild(t); t.x = Math.min(W - 12, f * W - 3); t.y = H + 4; });
  add(chart, plot);
  add(b, chart);
  const extra = F('Extra', { dir: 'HORIZONTAL', gap: 10, fill: true });
  add(extra, stat('Distance', '361 900 km', { sub: 'close to perigee', color: C.teal, size: 15 }),
    stat('Sunset', '16:08', { sub: 'Moon up 3 min later', color: C.accent, size: 15 }));
  add(b, extra);
  add(s, b);
  out.push(s);
}

// ============================================================= 06 Moon path
{
  const s = screen('06 Moon path', 5);
  const b = body({ gap: 16 });
  add(b, header('Moon path', { kicker: 'Tonight · Kyiv', back: true, size: 30 }));
  const W = 350, H = 260, sky = box('Sky diagram', W, H); sky.cornerRadius = 24; sky.clipsContent = true;
  sky.fills = [vlinear(stops([0, '#1B2650'], [1, '#0C1229']))]; sky.strokes = h.paint(C.line); sky.strokeWeight = 1;
  stars(sky, 99, 40, 180);
  const hz = 196;
  const p0 = [16, 250], c1 = [96, 0], c2 = [254, 0], p3 = [334, 250];
  vec(sky, 'Path', `M ${p0} C ${c1} ${c2} ${p3}`.replace(/,/g, ' '), { stroke: C.accent, sw: 2, open: true, dash: [6, 6], strokeOpacity: 0.8 });
  const bz = (t) => [0, 1].map((i) => (1 - t) ** 3 * p0[i] + 3 * (1 - t) ** 2 * t * c1[i] + 3 * (1 - t) * t * t * c2[i] + t ** 3 * p3[i]);
  const [x1, y1] = bz(0.12), [x2, y2] = bz(0.6);
  const ground = rect(W, H - hz, '#070B18', 0, 'Ground'); sky.appendChild(ground); ground.x = 0; ground.y = hz;
  ground.fills = [vlinear(stops([0, '#121A33'], [1, '#05070F']))];
  const hl = rect(W, 1.5, C.muted, 0, 'Horizon'); hl.opacity = 0.6; sky.appendChild(hl); hl.x = 0; hl.y = hz;
  const mm = moon(34, 0.76, true, { name: 'Moon now' }); sky.appendChild(mm); mm.x = x2 - 17; mm.y = y2 - 17;
  mm.effects = [drop(0, 0, 16, col(C.accent, 0.6))];
  const lbl = (txt, x, y, c) => { const t = T(txt, { size: 11, w: 'Semi Bold', color: c || C.muted }); sky.appendChild(t); t.x = x; t.y = y; };
  lbl('E', 18, hz + 10); lbl('S', W / 2 - 3, hz + 10); lbl('W', W - 30, hz + 10);
  lbl('Now 21:30 · 33°', x2 + 22, y2 - 8, C.accent);
  add(b, sky);
  const slider = F('Time scrubber', { gap: 8, fill: true });
  const tr = F('Track', { dir: 'HORIZONTAL', h: 6, w: 100, radius: 3, fill: true }); tr.fills = h.paint('#FFFFFF', 0.1);
  add(tr, rect(200, 6, C.accent, 3, 'Fill'));
  const lab = F('Labels', { dir: 'HORIZONTAL', justify: 'SPACE_BETWEEN', fill: true });
  ['12:00', '18:00', '00:00', '06:00'].forEach((l) => add(lab, T(l, { size: 11, color: C.dim })));
  add(slider, tr, lab);
  add(b, slider);
  const ev = F('Events', { dir: 'HORIZONTAL', gap: 10, fill: true });
  add(ev, stat('Rise', '13:42', { sub: 'ENE 68°', color: C.accent }), stat('Highest', '20:31', { sub: '34° above S', color: C.teal }),
    stat('Set', '03:18', { sub: 'WNW 292°', color: C.blue }));
  add(b, ev);
  const tip = card('Tip', { gap: 6, bg: C.surface2 });
  add(tip, T('Best viewing', { size: 13, w: 'Semi Bold', color: C.accent }),
    T('Around 20:30 the Moon is highest and its craters along the terminator show the sharpest shadows.', { size: 14, color: C.ink, lh: 20, fill: true }));
  add(b, tip);
  add(s, b);
  out.push(s);
}

// ============================================================= 07 Cycle (Learn)
{
  const s = screen('07 Lunar cycle', 6, { stars: 50 });
  const b = body({ gap: 16 });
  add(b, header('The lunar cycle', { kicker: 'Learn' }));
  const D = 350, dg = box('Cycle diagram', D, 330), cx = D / 2 + 22, cy = 165, R = 108;
  // sunlight from the left
  for (let i = 0; i < 5; i++) { const r = rect(26, 2, C.accent, 1, 'Ray'); r.opacity = 0.5; dg.appendChild(r); r.x = 0; r.y = cy - 70 + i * 35; }
  const sl = T('Sunlight', { size: 11, w: 'Semi Bold', color: C.accent }); dg.appendChild(sl); sl.x = 0; sl.y = cy - 84;
  const orbit = ell(dg, 'Orbit', R * 2, R * 2, cx - R, cy - R, []); orbit.strokes = h.paint(C.line); orbit.strokeWeight = 1.5; orbit.dashPattern = [4, 5];
  ell(dg, 'Earth', 54, 54, cx - 27, cy - 27, [radial(0.4, 0.4, 0.8, stops([0, '#7FB2FF'], [0.6, C.earth], [1, '#173F86']))], [drop(0, 0, 20, col(C.earth, 0.5))]);
  const ea = T('Earth', { size: 11, w: 'Semi Bold', color: C.muted }); dg.appendChild(ea); ea.x = cx - 14; ea.y = cy + 32;
  const names = ['New', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  names.forEach((n, i) => {
    const a = (180 - i * 45) * Math.PI / 180;           // new on the sun side, counter-clockwise
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
    const k = (1 - Math.cos(i * Math.PI / 4)) / 2;
    const m = moon(34, k, i < 4 || i === 4); dg.appendChild(m); m.x = x - 17; m.y = y - 17;
    const t = T(n, { size: 10, w: 'Medium', color: C.muted, align: 'CENTER' }); dg.appendChild(t);
    t.textAutoResize = 'WIDTH_AND_HEIGHT';
    const lr = Math.abs(Math.cos(a)) > 0.9 ? R + 26 : R + 32;
    const lx = cx + Math.cos(a) * lr + (Math.abs(Math.cos(a)) > 0.9 ? Math.sign(Math.cos(a)) * (t.width / 2 - 2) : 0), ly = cy + Math.sin(a) * lr;
    t.x = Math.max(0, Math.min(D - t.width, lx - t.width / 2)); t.y = ly - 6;
  });
  add(b, dg);
  const facts = F('Facts', { dir: 'HORIZONTAL', gap: 10, fill: true });
  add(facts, stat('Synodic month', '29.53 d', { sub: 'new moon to new moon', color: C.accent }),
    stat('Sidereal month', '27.32 d', { sub: 'one orbit vs. stars', color: C.blue }));
  add(b, facts);
  add(b, T('The Moon doesn\'t make its own light. As it orbits, we see a changing share of its sunlit half — that is the phase.', { size: 14, color: C.muted, lh: 21, fill: true }));
  add(s, b);
  pinBottom(s, tabBar(3));
  out.push(s);
}

// ============================================================= 08 Events
{
  const s = screen('08 Events', 7);
  const b = body({ gap: 16 });
  add(b, header('Upcoming', { kicker: 'Sky events' }));
  const chips = F('Filters', { dir: 'HORIZONTAL', gap: 8 });
  add(chips, chip('All', true), chip('Full moons'), chip('New moons'), chip('Eclipses'));
  add(b, chips);
  const list = F('List', { gap: 10, fill: true });
  const evs = [
    ['Full Moon', 'Beaver Moon', 'Tue, 24 Nov · 18:20', 'in 5 days', 1, true, null, true],
    ['Last Quarter', 'Half lit, rises after midnight', 'Wed, 2 Dec · 03:31', 'in 13 days', 0.5, false, null, false],
    ['New Moon', 'Darkest skies for stargazing', 'Wed, 9 Dec · 12:41', 'in 20 days', 0, true, null, true],
    ['Full Moon', 'Cold Moon · near perigee', 'Thu, 24 Dec · 07:04', 'in 35 days', 1, true, null, true],
    ['Lunar eclipse', 'Penumbral · subtle shading', 'Sat, 20 Feb 2027', 'in 93 days', 1, true, C.red, true],
  ];
  for (const [t, sub, when, inN, k, wx, tint, on] of evs) {
    const row = card(t, { dir: 'HORIZONTAL', align: 'CENTER', gap: 14, pad: 14 });
    const mb = box('Moon', 46, 46); const m = moon(46, k, wx); mb.appendChild(m);
    if (tint) { const shade = ell(mb, 'Eclipse shade', 46, 46, 0, 0, [radial(0.3, 0.3, 0.7, stops([0, tint, 0.15], [1, tint, 0.55]))]); }
    const tx = F('Text', { gap: 3, fill: true });
    add(tx, T(t, { size: 16, w: 'Semi Bold', fill: true }), T(sub, { size: 12, color: tint || C.accent, fill: true }), T(when, { size: 12, color: C.muted, fill: true }));
    const right = F('Right', { gap: 8, align: 'MAX' });
    const pill = F('Countdown', { dir: 'HORIZONTAL', px: 10, py: 5, radius: 10, bg: C.surface2 });
    add(pill, T(inN, { size: 11, w: 'Semi Bold', color: C.ink }));
    add(right, pill, toggle(on));
    add(row, mb, tx, right);
    add(list, row);
  }
  add(b, list);
  add(s, b);
  pinBottom(s, tabBar(2));
  out.push(s);
}

// ============================================================= 09 Distance
{
  const s = screen('09 Distance', 8, { stars: 50 });
  const b = body({ gap: 16 });
  add(b, header('Distance & size', { kicker: 'Learn', back: true }));
  const cmp = card('Perigee vs apogee', { dir: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'MAX', gap: 10, pad: 20 });
  const col1 = F('Perigee', { gap: 10, align: 'CENTER' }), col2 = F('Apogee', { gap: 10, align: 'CENTER' });
  add(col1, moon(140, 1, true, { name: 'Perigee moon' }), T('Perigee', { size: 14, w: 'Semi Bold' }), T('≈ 356 500 km', { size: 12, color: C.muted }));
  add(col2, moon(122, 1, true, { name: 'Apogee moon' }), T('Apogee', { size: 14, w: 'Semi Bold' }), T('≈ 406 700 km', { size: 12, color: C.muted }));
  add(cmp, col1, col2);
  add(b, cmp);
  add(b, T('At perigee a full moon looks about 14% wider and 30% brighter than at apogee.', { size: 14, color: C.muted, lh: 21, fill: true }));
  const orb = card('Orbit', { gap: 10 });
  const W = 316, O = box('Orbit diagram', W, 150);
  const oe = ell(O, 'Orbit', 280, 130, 18, 10, []); oe.strokes = h.paint(C.line); oe.strokeWeight = 1.5; oe.dashPattern = [4, 5];
  ell(O, 'Earth', 26, 26, 18 + 140 - 13 - 40, 75 - 13, [radial(0.4, 0.4, 0.8, stops([0, '#7FB2FF'], [1, '#173F86']))]);
  const mNow = moon(18, 0.76, true); O.appendChild(mNow); mNow.x = 214; mNow.y = 132;
  const lbl = (t, x, y, c) => { const n = T(t, { size: 11, w: 'Semi Bold', color: c || C.muted }); O.appendChild(n); n.x = x; n.y = y; };
  lbl('Perigee', 0, 56); lbl('Apogee', 264, 56); lbl('Today', 236, 124, C.accent);
  add(orb, O);
  const bar = F('Range', { gap: 6, fill: true });
  const tr = F('Track', { dir: 'HORIZONTAL', h: 6, w: 100, radius: 3, fill: true }); tr.fills = h.paint('#FFFFFF', 0.1);
  add(tr, rect(Math.round(284 * (392110 - 356500) / (406700 - 356500)), 6, C.teal, 3, 'Today'));
  const rl = F('Labels', { dir: 'HORIZONTAL', justify: 'SPACE_BETWEEN', fill: true });
  add(rl, T('356 500', { size: 11, color: C.dim }), T('Today 392 110 km', { size: 11, w: 'Semi Bold', color: C.teal }), T('406 700', { size: 11, color: C.dim }));
  add(bar, tr, rl);
  add(orb, bar);
  add(b, orb);
  add(s, b);
  out.push(s);
}

// ============================================================= 10 Settings
{
  const s = screen('10 Settings', 9);
  const b = body({ gap: 16 });
  add(b, header('Settings', { back: true }));
  const group = (title, rows) => {
    const g = F(title, { gap: 8, fill: true });
    add(g, T(title, { size: 12, w: 'Semi Bold', color: C.dim, upper: true, ls: 8 }));
    const c = card(title + ' card', { gap: 0, pad: 0 });
    rows.forEach(([label, trail, sub], i) => {
      const row = F(label, { dir: 'HORIZONTAL', gap: 12, px: 16, py: 13, align: 'CENTER', fill: true });
      const tx = F('Text', { gap: 2, fill: true });
      add(tx, T(label, { size: 15, w: 'Medium', fill: true }));
      if (sub) add(tx, T(sub, { size: 12, color: C.dim, fill: true }));
      add(row, tx, typeof trail === 'boolean' ? toggle(trail) : T(trail, { size: 14, color: C.muted }));
      add(c, row);
      if (i < rows.length - 1) { const d = rect(10, 1, C.line, 0, 'Divider'); add(c, d); d.layoutSizingHorizontal = 'FILL'; }
    });
    add(g, c);
    return g;
  };
  add(b,
    group('Place', [['Location', 'Kyiv'], ['Hemisphere', 'Northern']]),
    group('Notifications', [['Full moon', true, 'Evening before, 19:00'], ['New moon', true], ['Eclipses', true, '3 days ahead'], ['Daily moonrise', false]]),
    group('Display', [['Time format', '24-hour'], ['Distance', 'Kilometres']]));
  add(b, T('Lunaria 1.0 · positions from mean orbital elements', { size: 11, color: C.dim, align: 'CENTER', fill: true }));
  add(s, b);
  out.push(s);
}

figma.viewport.scrollAndZoomIntoView(out);
const shots = [];
for (const s of out) shots.push(await h.png(s, 1));
return { screens: out.map((s) => s.name), shots };
