// Realistic (3D-emoji style) smiley on Page 1, replacing the flat one.
const page = figma.root.children.find((p) => p.name === 'Page 1') || figma.currentPage;
await figma.setCurrentPageAsync(page);
for (const n of page.findAll((n) => n.parent === page && /^Smiley/.test(n.name))) n.remove();

const S = 400;
const c = (x, a = 1) => { const k = h.hex(x); return { r: k.r, g: k.g, b: k.b, a }; };
const stops = (...s) => s.map(([position, hex, a]) => ({ position, color: c(hex, a == null ? 1 : a) }));
const radial = (cx, cy, scale, st) => ({ type: 'GRADIENT_RADIAL',
  gradientTransform: [[scale, 0, 0.5 - scale * cx], [0, scale, 0.5 - scale * cy]], gradientStops: st });
const linear = (st) => ({ type: 'GRADIENT_LINEAR', gradientTransform: [[0, 1, 0], [-1, 0, 1]], gradientStops: st });
const blur = (r) => ({ type: 'LAYER_BLUR', radius: r, visible: true });
const inner = (x, y, r, col) => ({ type: 'INNER_SHADOW', color: col, offset: { x, y }, radius: r, spread: 0, visible: true, blendMode: 'NORMAL' });
const drop = (x, y, r, col) => ({ type: 'DROP_SHADOW', color: col, offset: { x, y }, radius: r, spread: 0, visible: true, blendMode: 'NORMAL' });

const box = figma.createFrame();
box.name = 'Smiley realistic'; box.resize(S + 80, S + 80); box.fills = []; box.clipsContent = false;
const O = 40; // inset so the shadow fits
function ell(name, w, hh, x, y, fills, effects) {
  const e = figma.createEllipse(); e.name = name; e.resize(w, hh); e.x = O + x; e.y = O + y;
  e.fills = fills; if (effects) e.effects = effects; box.appendChild(e); return e;
}

// contact shadow on the floor
ell('Floor shadow', 300, 44, 50, S - 6, [{ type: 'SOLID', color: { r: 0.25, g: 0.15, b: 0 }, opacity: 0.35 }], [blur(22)]);

// face body: warm volume + rim shading
ell('Face', S, S, 0, 0, [radial(0.36, 0.3, 0.72, stops([0, '#FFF2A8'], [0.35, '#FFD43B'], [0.75, '#FFB000'], [1, '#E98A00']))], [
  inner(0, -26, 60, c('#B85C00', 0.55)),  // darker underside
  inner(0, 14, 24, c('#FFFBE0', 0.7)),    // lit top rim
  inner(-10, 0, 40, c('#D97A00', 0.25)),  // right edge turning away
]);
// bounce light from the floor
ell('Bounce light', 230, 70, 85, 310, [{ type: 'SOLID', color: c('#FFF0A0'), opacity: 0.45 }], [blur(24)]);

// blush
for (const x of [52, 268]) ell('Cheek', 82, 46, x, 214, [{ type: 'SOLID', color: c('#FF6A4D'), opacity: 0.32 }], [blur(14)]);

// eyes
for (const x of [104, 252]) {
  ell('Eye', 46, 72, x, 106, [linear(stops([0, '#5C3612'], [1, '#241100']))], [
    inner(0, 6, 8, c('#000000', 0.45)), drop(0, 2, 2, c('#FFF6C0', 0.6))]);
  ell('Eye glint', 15, 18, x + 9, 117, [{ type: 'SOLID', color: c('#FFFFFF'), opacity: 0.95 }], [blur(0.6)]);
  ell('Eye glint small', 6, 6, x + 28, 154, [{ type: 'SOLID', color: c('#FFFFFF'), opacity: 0.6 }]);
}

// mouth: open smile, masked teeth + tongue
const MW = 220, MX = O + 90, MY = O + 236;
const mouthPath = `M 0 6 C 60 26 160 26 ${MW} 6 C ${MW - 14} 112 14 112 0 6 Z`;
function mouthShape(name) {
  const v = figma.createVector(); v.name = name;
  v.vectorPaths = [{ windingRule: 'NONZERO', data: mouthPath }];
  v.x = MX; v.y = MY; box.appendChild(v); return v;
}
const mask = mouthShape('Mouth mask'); mask.fills = h.paint('#000000'); mask.isMask = true;
const cavity = mouthShape('Mouth'); cavity.fills = [linear(stops([0, '#4A1300'], [1, '#2A0700']))];
const tongue = figma.createEllipse(); tongue.name = 'Tongue'; tongue.resize(130, 80);
tongue.x = MX + MW / 2 - 65; tongue.y = MY + 52;
tongue.fills = [radial(0.5, 0.25, 0.9, stops([0, '#FF8A8A'], [1, '#C93A45']))]; box.appendChild(tongue);
const teeth = figma.createRectangle(); teeth.name = 'Teeth'; teeth.resize(MW, 34);
teeth.x = MX; teeth.y = MY - 4; teeth.bottomLeftRadius = teeth.bottomRightRadius = 10;
teeth.fills = [linear(stops([0, '#FFFFFF'], [1, '#E9E2D6']))];
teeth.effects = [drop(0, 3, 4, c('#000000', 0.3))]; box.appendChild(teeth);
const inside = mouthShape('Mouth inner shade'); inside.fills = [];
inside.effects = [inner(0, 8, 14, c('#000000', 0.55))];
const mouth = figma.group([mask, cavity, tongue, teeth, inside], box); mouth.name = 'Mouth';
// lip edge catching light
const lip = mouthShape('Lip'); lip.fills = []; lip.strokes = h.paint('#C46A00', 0.7); lip.strokeWeight = 3;
lip.effects = [drop(0, 3, 3, c('#FFF3B0', 0.8))];

// specular highlight on top — last so it sits above everything
const spec = ell('Specular', 170, 92, 70, 26, [linear(stops([0, '#FFFFFF', 0.9], [1, '#FFFFFF', 0]))], [blur(5)]);
spec.rotation = 18;
ell('Specular dot', 26, 18, 70, 64, [{ type: 'SOLID', color: c('#FFFFFF'), opacity: 0.85 }], [blur(2)]);

figma.viewport.scrollAndZoomIntoView([box]);
return h.png(box, 1);
