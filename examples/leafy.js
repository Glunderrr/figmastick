// Demo: 5 mobile screens (390x844) for a plant-care app "Leafy", all auto-layout.
// figma run examples/leafy.js
const C = {
  bg: '#F5F6F0', surface: '#FFFFFF', ink: '#17251B', muted: '#6E7C71', line: '#E3E7DF',
  primary: '#2E7A4C', primarySoft: '#E2EFE5', leaf: '#3F9A5F', leafDark: '#1F5C37',
  pot: '#C8734B', potDark: '#A85A37', water: '#3F86BA', waterSoft: '#E1EDF6', sun: '#E9A23B', sunSoft: '#FBF0DC',
};
const FAM = 'Inter';
for (const s of ['Regular', 'Medium', 'Semi Bold', 'Bold']) await figma.loadFontAsync({ family: FAM, style: s });

const FILLW = new Set(), GROW = new Set();
const rgb = (hx) => { const c = h.hex(hx); return { r: c.r, g: c.g, b: c.b }; };

function T(str, o = {}) {
  const t = figma.createText();
  t.fontName = { family: FAM, style: o.w || 'Regular' };
  t.characters = str;
  t.fontSize = o.size || 14;
  t.fills = h.paint(o.color || C.ink, o.opacity);
  if (o.lh) t.lineHeight = { unit: 'PIXELS', value: o.lh };
  if (o.ls) t.letterSpacing = { unit: 'PERCENT', value: o.ls };
  if (o.align) t.textAlignHorizontal = o.align;
  if (o.fill) FILLW.add(t.id);
  if (o.name) t.name = o.name;
  return t;
}

// Auto-layout frame. Hugs content unless w/h given; o.fill -> stretch to parent width.
function F(name, o = {}) {
  const f = figma.createFrame();
  f.name = name;
  f.layoutMode = o.dir || 'VERTICAL';
  f.primaryAxisSizingMode = 'AUTO';
  f.counterAxisSizingMode = 'AUTO';
  f.itemSpacing = o.gap || 0;
  const px = o.px != null ? o.px : (o.pad || 0), py = o.py != null ? o.py : (o.pad || 0);
  f.paddingLeft = f.paddingRight = px;
  f.paddingTop = f.paddingBottom = py;
  f.fills = o.bg ? h.paint(o.bg) : [];
  f.clipsContent = false; // let card shadows breathe
  if (o.radius) f.cornerRadius = o.radius;
  if (o.stroke) { f.strokes = h.paint(o.stroke); f.strokeWeight = 1; f.strokeAlign = 'INSIDE'; }
  if (o.align) f.counterAxisAlignItems = o.align;          // MIN | CENTER | MAX
  if (o.justify) f.primaryAxisAlignItems = o.justify;      // MIN | CENTER | MAX | SPACE_BETWEEN
  const horiz = f.layoutMode === 'HORIZONTAL';
  if (o.w || o.h) {
    f.resize(o.w || 100, o.h || 100);
    if (o.w) horiz ? (f.primaryAxisSizingMode = 'FIXED') : (f.counterAxisSizingMode = 'FIXED');
    if (o.h) horiz ? (f.counterAxisSizingMode = 'FIXED') : (f.primaryAxisSizingMode = 'FIXED');
  }
  if (o.fill) FILLW.add(f.id);
  if (o.grow) GROW.add(f.id);
  if (o.shadow) f.effects = [{ type: 'DROP_SHADOW', color: { r: 0.09, g: 0.15, b: 0.1, a: 0.08 },
    offset: { x: 0, y: 6 }, radius: 18, spread: 0, visible: true, blendMode: 'NORMAL' }];
  return f;
}

function add(parent, ...kids) {
  for (const k of kids.flat()) {
    if (!k) continue;
    parent.appendChild(k);
    if (FILLW.has(k.id)) {
      k.layoutSizingHorizontal = 'FILL';
      if (k.type === 'TEXT') k.textAutoResize = 'HEIGHT';
    }
    if (GROW.has(k.id)) k.layoutGrow = 1;
  }
  return parent;
}

function circle(d, color, name = 'Circle') {
  const e = figma.createEllipse(); e.name = name; e.resize(d, d); e.fills = h.paint(color); return e;
}
function rect(w, hh, color, r = 0, name = 'Rect') {
  const x = figma.createRectangle(); x.name = name; x.resize(w, hh); x.fills = h.paint(color); x.cornerRadius = r; return x;
}

// Stylised potted plant on a soft gradient — pure vector, scales to any box.
function plantArt(w, hh, o = {}) {
  const f = figma.createFrame();
  f.name = o.name || 'Plant art';
  f.resize(w, hh);
  f.clipsContent = true;
  f.cornerRadius = o.radius || 0;
  const [a, b] = o.tint || ['#DCEBDD', '#BFDCC6'];
  f.fills = [{ type: 'GRADIENT_LINEAR', gradientTransform: [[0, 1, 0], [-1, 0, 1]],
    gradientStops: [{ position: 0, color: { ...rgb(a), a: 1 } }, { position: 1, color: { ...rgb(b), a: 1 } }] }];
  const s = Math.min(w, hh);
  const cx = w / 2, base = hh * 0.86;
  const potW = s * 0.34, potH = s * 0.26;
  const pot = rect(potW, potH, C.pot, s * 0.04, 'Pot');
  pot.x = cx - potW / 2; pot.y = base - potH;
  const rim = rect(potW * 1.12, potH * 0.22, C.potDark, s * 0.02, 'Rim');
  rim.x = cx - rim.width / 2; rim.y = pot.y - rim.height * 0.4;
  const leaves = [];
  const L = o.leaves || [[-38, 0.48], [0, 0.6], [38, 0.48], [-70, 0.36], [70, 0.36]];
  L.forEach(([deg, len], i) => {
    const lw = s * 0.17, lh = s * len;
    const e = figma.createEllipse();
    e.name = 'Leaf'; e.resize(lw, lh);
    e.fills = h.paint(i % 2 ? C.leafDark : C.leaf);
    // rotate around the leaf's bottom-centre so all leaves grow out of the pot
    const r = (deg * Math.PI) / 180, px = cx, py = rim.y + 2;
    const cos = Math.cos(r), sin = Math.sin(r);
    // local bottom-centre = (lw/2, lh); want it at (px, py)
    const tx = px - (cos * (lw / 2) + sin * lh);
    const ty = py - (-sin * (lw / 2) + cos * lh);
    e.relativeTransform = [[cos, sin, tx], [-sin, cos, ty]];
    leaves.push(e);
  });
  for (const n of [...leaves, pot, rim]) f.appendChild(n);
  return f;
}

function statusBar(dark = false) {
  const col = dark ? '#FFFFFF' : C.ink;
  const sb = F('Status bar', { dir: 'HORIZONTAL', w: 390, h: 47, px: 28, justify: 'SPACE_BETWEEN', align: 'CENTER' });
  const icons = F('Icons', { dir: 'HORIZONTAL', gap: 5, align: 'CENTER' });
  const bars = F('Signal', { dir: 'HORIZONTAL', gap: 2, align: 'MAX' });
  [5, 7, 9, 11].forEach((hh) => add(bars, rect(3, hh, col, 1, 'Bar')));
  const batt = F('Battery', { dir: 'HORIZONTAL', w: 25, h: 12, pad: 2, radius: 3, stroke: col });
  add(batt, rect(17, 8, col, 1.5, 'Level'));
  add(icons, bars, batt);
  add(sb, T('9:41', { size: 16, w: 'Semi Bold', color: col }), icons);
  return sb;
}

function tabBar(active) {
  const bar = F('Tab bar', { dir: 'HORIZONTAL', w: 390, h: 84, bg: C.surface, py: 10, px: 12, align: 'MIN', stroke: C.line });
  bar.strokeTopWeight = 1; bar.strokeBottomWeight = bar.strokeLeftWeight = bar.strokeRightWeight = 0;
  ['Today', 'Plants', 'Calendar', 'Profile'].forEach((label, i) => {
    const on = i === active;
    const it = F(label, { gap: 6, align: 'CENTER', fill: true });
    add(it,
      F('Icon', { w: 26, h: 26, radius: 8, bg: on ? C.primary : C.line }),
      T(label, { size: 11, w: on ? 'Semi Bold' : 'Medium', color: on ? C.primary : C.muted }));
    add(bar, it);
  });
  return bar;
}

function button(label, o = {}) {
  const b = F(label + ' button', { dir: 'HORIZONTAL', h: 56, w: 100, radius: 16, justify: 'CENTER', align: 'CENTER',
    bg: o.ghost ? null : C.primary, fill: true });
  add(b, T(label, { size: 16, w: 'Semi Bold', color: o.ghost ? C.primary : '#FFFFFF' }));
  return b;
}

function chip(label, on) {
  const c = F('Chip ' + label, { dir: 'HORIZONTAL', px: 16, py: 9, radius: 18,
    bg: on ? C.primary : C.surface, stroke: on ? null : C.line });
  add(c, T(label, { size: 14, w: 'Medium', color: on ? '#FFFFFF' : C.ink }));
  return c;
}

// Screen = fixed 390x844 vertical stack; tab bar pinned to the bottom (absolute).
function screen(name, x, o = {}) {
  const s = F(name, { w: 390, h: 844, bg: C.bg });
  s.clipsContent = true;
  s.x = x; s.y = 0;
  if (!o.noStatus) add(s, statusBar());
  return s;
}
function pinBottom(s, node) {
  add(s, node);
  node.layoutPositioning = 'ABSOLUTE';
  node.x = 0; node.y = 844 - node.height;
}
function body(o = {}) { return F('Body', { gap: o.gap || 20, px: 20, py: o.py != null ? o.py : 12, fill: true }); }

// ---------------------------------------------------------------- page
const page = await h.page('Leafy screens');
for (const n of [...page.children]) n.remove();
const X = (i) => i * 470;
const out = [];

// 01 Onboarding --------------------------------------------------------
{
  const s = screen('01 Onboarding', X(0));
  const b = F('Body', { gap: 28, px: 24, py: 12, fill: true });
  const art = plantArt(342, 380, { radius: 32, name: 'Hero art' });
  const copy = F('Copy', { gap: 12, fill: true });
  add(copy,
    T('Grow happy plants,\nwithout the guesswork', { size: 30, w: 'Bold', lh: 36, ls: -1, fill: true }),
    T('Leafy reminds you when to water, feed and repot — tuned to each plant and the light in your room.',
      { size: 16, color: C.muted, lh: 24, fill: true }));
  const dots = F('Pager', { dir: 'HORIZONTAL', gap: 6, align: 'CENTER' });
  add(dots, rect(22, 6, C.primary, 3, 'Dot active'), rect(6, 6, C.line, 3, 'Dot'), rect(6, 6, C.line, 3, 'Dot'));
  const actions = F('Actions', { gap: 4, fill: true });
  add(actions, button('Get started'), button('I already have an account', { ghost: true }));
  add(b, art, copy, dots, actions);
  add(s, b);
  out.push(s);
}

// 02 Today ---------------------------------------------------------------
{
  const s = screen('02 Today', X(1));
  const b = body();
  const head = F('Header', { dir: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', fill: true });
  const hi = F('Greeting', { gap: 2 });
  add(hi, T('Good morning', { size: 14, color: C.muted }), T('Alex', { size: 26, w: 'Bold', ls: -1 }));
  const av = F('Avatar', { dir: 'HORIZONTAL', w: 44, h: 44, radius: 22, bg: C.primarySoft, justify: 'CENTER', align: 'CENTER' });
  add(av, T('R', { size: 18, w: 'Semi Bold', color: C.primary }));
  add(head, hi, av);

  const card = F('Today card', { gap: 10, pad: 20, radius: 24, bg: C.primary, fill: true });
  const track = F('Progress', { dir: 'HORIZONTAL', h: 8, w: 100, radius: 4, bg: '#FFFFFF', fill: true });
  track.fills = h.paint('#FFFFFF', 0.25);
  add(track, rect(116, 8, '#FFFFFF', 4, 'Done'));
  add(card,
    T('Today', { size: 14, color: '#FFFFFF', opacity: 0.75 }),
    T('3 plants need care', { size: 24, w: 'Bold', color: '#FFFFFF', ls: -1 }),
    track,
    T('1 of 3 done', { size: 13, color: '#FFFFFF', opacity: 0.75 }));

  const sec = F('Section header', { dir: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', fill: true });
  add(sec, T('Needs water', { size: 18, w: 'Semi Bold' }), T('See all', { size: 14, w: 'Medium', color: C.primary }));

  const tasks = F('Tasks', { gap: 10, fill: true });
  [['Monstera', 'Living room · every 7 days', ['#DCEBDD', '#BFDCC6'], true],
   ['Fiddle-leaf fig', 'Bedroom · every 10 days', ['#E5EEDC', '#CFE0BC'], false],
   ['Snake plant', 'Balcony · every 14 days', ['#E7ECE2', '#D2DCCB'], false]].forEach(([n, sub, tint, done]) => {
    const row = F(n, { dir: 'HORIZONTAL', gap: 12, pad: 12, radius: 18, bg: C.surface, align: 'CENTER', fill: true, shadow: true });
    const txt = F('Text', { gap: 3, fill: true });
    add(txt, T(n, { size: 16, w: 'Semi Bold', fill: true }), T(sub, { size: 13, color: C.muted, fill: true }));
    const chk = F('Check', { dir: 'HORIZONTAL', w: 28, h: 28, radius: 14, justify: 'CENTER', align: 'CENTER',
      bg: done ? C.primary : null, stroke: done ? null : C.line });
    if (done) add(chk, rect(10, 10, '#FFFFFF', 5, 'Tick'));
    add(row, plantArt(56, 56, { radius: 14, tint }), txt, chk);
    txt.layoutSizingHorizontal = 'FILL';
    add(tasks, row);
  });

  const tip = F('Tip', { gap: 6, pad: 16, radius: 18, bg: C.waterSoft, fill: true });
  add(tip, T('Tip of the day', { size: 13, w: 'Semi Bold', color: C.water }),
    T('Water in the morning so leaves dry before evening — it keeps fungus away.', { size: 14, lh: 20, fill: true }));

  add(b, head, card, sec, tasks, tip);
  add(s, b);
  pinBottom(s, tabBar(0));
  out.push(s);
}

// 03 My plants ----------------------------------------------------------
{
  const s = screen('03 My plants', X(2));
  const b = body({ gap: 16 });
  const head = F('Header', { dir: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', fill: true });
  const plus = F('Add', { dir: 'HORIZONTAL', w: 44, h: 44, radius: 22, bg: C.primary, justify: 'CENTER', align: 'CENTER' });
  add(plus, T('+', { size: 24, w: 'Medium', color: '#FFFFFF' }));
  add(head, T('My plants', { size: 28, w: 'Bold', ls: -1 }), plus);
  const search = F('Search', { dir: 'HORIZONTAL', h: 48, w: 100, px: 16, radius: 14, bg: C.surface, stroke: C.line, align: 'CENTER', gap: 10, fill: true });
  add(search, circle(16, C.line, 'Search icon'), T('Search plants', { size: 15, color: C.muted }));
  const chips = F('Filters', { dir: 'HORIZONTAL', gap: 8 });
  add(chips, chip('All', true), chip('Living room'), chip('Bedroom'), chip('Balcony'));
  const grid = F('Grid', { gap: 12, fill: true });
  const plants = [
    ['Monstera', 'Water tomorrow', ['#DCEBDD', '#BFDCC6']],
    ['Pothos', 'Water in 3 days', ['#E5EEDC', '#CFE0BC']],
    ['Calathea', 'Mist today', ['#E1ECEA', '#C3DCD6']],
    ['Snake plant', 'Water in 9 days', ['#ECEBE0', '#D9D6C2']],
  ];
  for (let r = 0; r < 2; r++) {
    const row = F('Row', { dir: 'HORIZONTAL', gap: 12, fill: true });
    for (let c = 0; c < 2; c++) {
      const [n, sub, tint] = plants[r * 2 + c];
      const card = F(n, { gap: 8, pad: 10, radius: 20, bg: C.surface, fill: true, shadow: true });
      const art = plantArt(155, 130, { radius: 14, tint });
      add(card, art, T(n, { size: 15, w: 'Semi Bold', fill: true }),
        T(sub, { size: 12, color: n === 'Calathea' ? C.water : C.muted, w: n === 'Calathea' ? 'Medium' : 'Regular', fill: true }));
      add(row, card);
    }
    add(grid, row);
  }
  add(b, head, search, chips, grid);
  add(s, b);
  pinBottom(s, tabBar(1));
  out.push(s);
}

// 04 Plant detail -------------------------------------------------------
{
  const s = screen('04 Plant detail', X(3), { noStatus: true });
  s.layoutMode = 'NONE';
  const hero = plantArt(390, 380, { name: 'Hero', tint: ['#D5E8D8', '#A9D0B4'],
    leaves: [[-45, 0.5], [-15, 0.68], [15, 0.68], [45, 0.5], [-75, 0.36], [75, 0.36]] });
  s.appendChild(hero);
  const sb = statusBar(); s.appendChild(sb); sb.x = 0; sb.y = 0;
  const back = figma.createFrame(); back.name = 'Back'; back.resize(40, 40); back.cornerRadius = 20;
  back.fills = h.paint(C.surface);
  back.effects = [{ type: 'DROP_SHADOW', color: { r: 0.09, g: 0.15, b: 0.1, a: 0.12 }, offset: { x: 0, y: 4 },
    radius: 12, spread: 0, visible: true, blendMode: 'NORMAL' }];
  // chevron from two rounded strokes meeting at the left tip
  for (const sign of [1, -1]) {
    const bar = rect(10, 2.2, C.ink, 1.1, 'Chevron'); back.appendChild(bar);
    const r = (sign * 45 * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
    const px = 16, py = 20; // tip; bar's local (0, 1.1) sits on it
    bar.relativeTransform = [[cos, sin, px - sin * 1.1], [-sin, cos, py - cos * 1.1]];
  }
  s.appendChild(back); back.x = 20; back.y = 56;

  const sheet = F('Sheet', { w: 390, h: 494, gap: 20, px: 24, py: 28, bg: C.surface });
  sheet.topLeftRadius = sheet.topRightRadius = 28;
  const title = F('Title', { dir: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', fill: true });
  const names = F('Names', { gap: 2 });
  add(names, T('Monstera', { size: 28, w: 'Bold', ls: -1 }), T('Monstera deliciosa', { size: 14, color: C.muted }));
  const room = F('Room', { dir: 'HORIZONTAL', px: 12, py: 6, radius: 12, bg: C.primarySoft });
  add(room, T('Living room', { size: 13, w: 'Medium', color: C.primary }));
  add(title, names, room);

  const stats = F('Stats', { dir: 'HORIZONTAL', gap: 10, fill: true });
  [['Water', 'Every 7 d', C.waterSoft, C.water], ['Light', 'Bright', C.sunSoft, C.sun], ['Humidity', '60 %', C.primarySoft, C.primary]]
    .forEach(([l, v, bg, accent]) => {
      const tile = F(l, { gap: 4, pad: 12, radius: 16, bg, fill: true });
      add(tile, T(l, { size: 12, w: 'Medium', color: accent }), T(v, { size: 16, w: 'Semi Bold' }));
      add(stats, tile);
    });

  const sched = F('Care schedule', { gap: 12, fill: true });
  add(sched, T('Care schedule', { size: 18, w: 'Semi Bold' }));
  [['Watering', 'Tomorrow', C.water], ['Fertilizing', 'In 12 days', C.sun], ['Repotting', 'March', C.pot]].forEach(([n, when, col]) => {
    const row = F(n, { dir: 'HORIZONTAL', gap: 12, align: 'CENTER', fill: true });
    const lbl = T(n, { size: 15, w: 'Medium', fill: true });
    add(row, circle(10, col, 'Dot'), lbl, T(when, { size: 14, color: C.muted }));
    add(sched, row);
  });
  add(sheet, title, stats, sched, button('Mark as watered'));
  s.appendChild(sheet); sheet.x = 0; sheet.y = 350;
  out.push(s);
}

// 05 Profile ------------------------------------------------------------
{
  const s = screen('05 Profile', X(4));
  const b = body();
  const user = F('User', { dir: 'HORIZONTAL', gap: 14, align: 'CENTER', fill: true });
  const av = F('Avatar', { dir: 'HORIZONTAL', w: 64, h: 64, radius: 32, bg: C.primary, justify: 'CENTER', align: 'CENTER' });
  add(av, T('RV', { size: 22, w: 'Semi Bold', color: '#FFFFFF' }));
  const who = F('Who', { gap: 2 });
  add(who, T('Alex M.', { size: 20, w: 'Semi Bold' }), T('Plant parent since 2025', { size: 14, color: C.muted }));
  add(user, av, who);

  const stats = F('Stats', { dir: 'HORIZONTAL', gap: 10, fill: true });
  [['12', 'plants'], ['48', 'waterings'], ['5', 'day streak']].forEach(([v, l]) => {
    const tile = F(l, { gap: 2, pad: 14, radius: 18, bg: C.surface, fill: true, align: 'CENTER', shadow: true });
    add(tile, T(v, { size: 22, w: 'Bold', color: C.primary }), T(l, { size: 12, color: C.muted }));
    add(stats, tile);
  });

  const group = F('Settings', { radius: 20, bg: C.surface, fill: true, shadow: true });
  const rows = [['Notifications', 'toggle', C.primarySoft], ['Reminder time', '08:00', C.waterSoft],
    ['Units', 'Metric', C.sunSoft], ['Help & support', '', C.primarySoft], ['About Leafy', 'v1.0', C.waterSoft]];
  rows.forEach(([label, trail, tint], i) => {
    const row = F(label, { dir: 'HORIZONTAL', h: 58, w: 100, px: 16, gap: 12, align: 'CENTER', fill: true });
    const lbl = T(label, { size: 15, w: 'Medium', fill: true });
    let tr = null;
    if (trail === 'toggle') {
      tr = figma.createFrame(); tr.name = 'Toggle on'; tr.resize(44, 26); tr.cornerRadius = 13; tr.fills = h.paint(C.primary);
      const k = circle(20, '#FFFFFF', 'Knob'); tr.appendChild(k); k.x = 21; k.y = 3;
    } else if (trail) tr = T(trail, { size: 14, color: C.muted });
    add(row, F('Icon', { w: 32, h: 32, radius: 10, bg: tint }), lbl, tr);
    add(group, row);
    if (i < rows.length - 1) {
      const d = rect(10, 1, C.line, 0, 'Divider'); add(group, d); d.layoutSizingHorizontal = 'FILL';
    }
  });
  add(b, T('Profile', { size: 28, w: 'Bold', ls: -1 }), user, stats, group);
  add(s, b);
  pinBottom(s, tabBar(3));
  out.push(s);
}

figma.viewport.scrollAndZoomIntoView(out);
const shots = [];
for (const s of out) shots.push(await h.png(s, 1));
return { screens: out, shots };
