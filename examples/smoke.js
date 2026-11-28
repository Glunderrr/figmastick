// First-run check: makes a "Bridge test" page with an auto-layout card and exports it.
// figma run examples/smoke.js   (or paste into the figma_run MCP tool)
await h.page('Bridge test');
const card = h.frame({ name: 'Card', w: 320, h: 10, x: 0, y: 0, fill: '#FFFFFF', radius: 16,
  layout: 'VERTICAL', gap: 8, padding: 24, hug: true });
card.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.12 }, offset: { x: 0, y: 4 },
  radius: 16, spread: 0, visible: true, blendMode: 'NORMAL' }];
await h.text('Claude Bridge works', { size: 20, style: 'Bold', color: '#1A1A2E', parent: card });
await h.text('This card was created by code from the terminal.', { size: 14, color: '#555566', parent: card });
figma.viewport.scrollAndZoomIntoView([card]);
return { card, image: await h.png(card, 2) };
