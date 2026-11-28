---
name: figmastick
description: Create and edit the Figma file the user has open in Figma Desktop, through the figmastick MCP tools (figma_status, figma_run, figma_tree, figma_screenshot, figma_export) and the "Claude Bridge" development plugin. Use whenever the user wants to build, change, restyle, rename, bulk-edit, inspect or export layers in their own Figma files ("make screens in Figma", "rename the layers", "export PNGs", "зміни у фігмі", "згенеруй фрейми").
---

# figmastick

Claude writes Figma **Plugin API JavaScript**; the Claude Bridge plugin runs it inside Figma
Desktop, in the file the user has open. Chain: MCP tool -> local server (127.0.0.1:3055) ->
plugin -> file.

## Preconditions
- `figma_status` must report `plugin: connected`. If not, ask the user to open the target file in
  Figma Desktop and run **Plugins > Development > Claude Bridge**. Never guess or retry blindly.
- First-time setup of the plugin: Figma Desktop > Plugins > Development > Import plugin from
  manifest -> `plugin/manifest.json` of this repository.
- Files cannot be created by the Plugin API — the user opens/creates the file; pages, frames and
  everything inside are made by code.

## Workflow
1. Look first: `figma_tree` (current page, depth 3) or `figma_tree {node_id, depth: 5}`.
2. Change: `figma_run {code}`. Code is an async function body; `figma` and `h` are in scope;
   `return` a value (nodes are auto-summarized to {id,name,type,x,y,w,h}). `h.log(...)` -> logs.
   Long scripts: write them to a .js file and pass its contents.
3. Verify visually: `figma_screenshot {node_id}` after every visible change; judge from the image,
   never report success from the JSON alone.
4. Each `figma_run` is ONE undo step (Cmd+Z). Bulk/destructive edits: tell the user first what will
   change; for big rewrites duplicate the page/frame first (`node.clone()`).
5. Deliverables: `figma_export {node_id, format: png|jpg|svg|pdf, scale, path}`.
   Screenshots are temporary (~/.figmastick/shots, wiped when the plugin window closes);
   only `figma_export` files are kept (~/.figmastick/out or the given path).
   Never save check screenshots elsewhere (no CLI `shot -o` into scratch/tmp dirs): copies
   outside ~/.figmastick/shots are not cleaned up and clutter the disk.

Without MCP the same works from a shell: `figma status | tree | run FILE.js | shot ID | export ID`.

## Helpers `h`
- `h.hex('#RRGGBB[AA]')` -> {r,g,b,a} 0..1; `h.paint(hex, opacity?)` -> fills array
- `await h.font(family='Inter', style='Regular')` loads & returns fontName
- `await h.loadFontsOf(textNode)` — REQUIRED before editing an existing text's characters/size
- `await h.text(str, {size, color, family, style, parent, x, y, name})`
- `h.frame({name, w, h, x, y, fill, radius, layout:'VERTICAL'|'HORIZONTAL', gap, padding, hug, parent})`
- `await h.byId(id)`, `h.find(nameOrRegExpOrFn, root?)` (current page), `await h.allPages()`
- `await h.page(name)` find-or-create page and switch to it
- `h.tree(node, depth)`, `await h.png(node, scale)`, `await h.svg(node)` (temporary, for checking)

## Plugin API gotchas
- documentAccess is dynamic-page: use `getNodeByIdAsync`, `setCurrentPageAsync`,
  `loadAllPagesAsync()` before `figma.root.findAll`. Sync variants throw.
- Colors are 0..1, not 0..255. `fills`/`strokes`/`effects` are immutable arrays: clone, change, reassign.
- Text: load every font before touching characters/fontSize/fontName (else "unloaded font").
- Auto-layout children: set `layoutSizingHorizontal = 'FILL'|'HUG'|'FIXED'` AFTER appendChild.
- `resize()` on an auto-layout frame with hug sizing is overridden by hugging.
- Large jobs (>~2000 nodes) — split into batches or raise `timeout`; default 120 s.
- Vectors: setting `vectorPaths` rebases the path to its bbox and MOVES the node there. Append the
  vector to its parent at x=y=0 first, then set the path — absolute coordinates are then preserved.
- Radial gradients: stop positions are fractions of the ellipse RADIUS, so a glow that must reach
  past an inner disk needs alpha left at stops 0.5–1, not fading out by 0.5.
- Masks: `isMask = true` on the bottom layer of a `figma.group([...])`; a LAYER_BLUR on the mask
  softens the masked edge.

## Worked examples (repository `examples/`)
- `smoke.js` — first-run check: a card on a "Bridge test" page.
- `leafy.js` — light plant-care UI kit.
- `lunaria.js` — dark 10-screen app with a reusable `moon(d, k, waxing)` renderer.
- `smiley_real.js` — 3D-looking emoji from gradients, masks and blurs.
