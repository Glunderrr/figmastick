# figmastick

Let Claude (or any MCP client) **build and edit the Figma file you have open**, then look at
the result and fix it itself.

Claude writes [Figma Plugin API](https://www.figma.com/plugin-docs/) JavaScript; a small
development plugin runs it inside Figma Desktop. No fixed menu of "create rectangle" tools.
The model gets the whole Plugin API plus a few helpers, and a screenshot tool to check its work.

```
Claude ──MCP──▶ mcp_server.py ──HTTP──▶ local server ◀──poll── Claude Bridge plugin ──▶ your Figma file
  ◀─────────── JSON + screenshots ◀──────────────────────────── results ◀──────────────────┘
```

- **Zero dependencies.** Python 3.9+ stdlib, no npm, no WebSocket server, no build step.
- **Arbitrary code, one undo step.** Each run is a single Cmd+Z.
- **Sees its own work.** `figma_screenshot` returns the rendered PNG straight to the model.
- **Local only.** The server listens on 127.0.0.1, rejects foreign `Host` headers, and runs code
  only for callers holding the secret in `~/.figmastick/token`. The plugin's manifest allows
  network access to `localhost:3055` and nothing else.

## Tools

| Tool | What it does |
|---|---|
| `figma_status` | Is the plugin connected, which file/page is open |
| `figma_run` | Run Plugin API JS (`figma` and helpers `h` in scope), return JSON; exported PNGs shown inline |
| `figma_tree` | Layer tree of the page or a node |
| `figma_screenshot` | PNG of a node or the selection, returned as an image |
| `figma_export` | Save a node as PNG / JPG / SVG / PDF |

## Install

### 1. The Figma plugin (once)

1. Clone this repo.
2. Figma Desktop → **Plugins → Development → Import plugin from manifest…** → `plugin/manifest.json`.
3. In the file you want to work on: **Plugins → Development → Claude Bridge**. Its window says
   `connected` once a client has started the server.

### 2. The MCP server

**Claude Code: as a plugin** (MCP server + skill with the Plugin API gotchas):

```
/plugin marketplace add Glunderrr/figmastick
/plugin install figmastick@figmastick
```

**Claude Code: MCP only**

```bash
claude mcp add figmastick -s user -- python3 /path/to/figmastick/mcp_server.py
```

**Claude Desktop / Cursor / others**: add to `claude_desktop_config.json` or `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "figmastick": {
      "command": "python3",
      "args": ["/path/to/figmastick/mcp_server.py"]
    }
  }
}
```

The client starts `mcp_server.py`, and it starts the local job server when first needed.
Nothing has to be kept running in a terminal.

## Try it

With the plugin running, ask: *"Using figmastick, make a pricing page with three cards on a new
page, then screenshot it and fix anything that looks off."*

Or run an example yourself: paste `examples/smoke.js` into `figma_run`, or use the CLI below.

## Writing code for `figma_run`

The code is the body of an async function. `figma` (the Plugin API) and `h` are in scope.
Return any JSON-able value; nodes are summarized to `{id, name, type, x, y, w, h}`.

```js
await h.page('Demo');
const card = h.frame({ name: 'Card', w: 320, h: 10, fill: '#FFFFFF', radius: 16,
  layout: 'VERTICAL', gap: 8, padding: 24, hug: true });
await h.text('Hello from Claude', { size: 20, style: 'Bold', parent: card });
figma.viewport.scrollAndZoomIntoView([card]);
return card;
```

Helpers: `h.hex`, `h.paint`, `h.font`, `h.loadFontsOf`, `h.text`, `h.frame`, `h.byId`, `h.find`,
`h.allPages`, `h.page`, `h.tree`, `h.png`, `h.svg`, `h.log`. See
[`skills/figmastick/SKILL.md`](skills/figmastick/SKILL.md) for the full list and the Plugin API
pitfalls the model should know. The MCP server also sends that list to the client as instructions.

Bigger examples in [`examples/`](examples): a UI kit, a 10-screen dark app, a 3D emoji.

## CLI

The same bridge from a terminal, which is handy for scripts and debugging:

```bash
./figma status
./figma run examples/smoke.js        # or: ./figma run -e 'return h.tree()'
./figma tree [NODE_ID] -d 4
./figma shot NODE_ID -s 2 -o card.png
./figma export NODE_ID -f svg
./figma stop
```

Exit codes: 0 ok, 1 script error, 2 plugin not connected, 3 timeout, 4 server error.

## How it works

- `plugin/ui.html`: the plugin's hidden iframe, the only part of a Figma plugin allowed to use
  the network. It long-polls `GET /next` for jobs and posts results back.
- `plugin/code.js`: runs each job as an `AsyncFunction(figma, h)` and commits it as one undo step.
- `figmastick.py`: the job server (queue, ack and re-delivery of jobs lost on a dead poll,
  timeouts) plus the client library.
- `mcp_server.py` / `figma`: two front ends to the same client.

Runtime files live in `~/.figmastick/` (override with `FIGMASTICK_STATE`): the token, the
log, `out/` for exports you asked for (kept), and `shots/` for check screenshots, which is emptied
automatically when the plugin window closes.
The port is 3055. Changing it also needs edits in `plugin/ui.html` and `plugin/manifest.json`.

## Limits

- Works on the file open in Figma Desktop while the plugin is running. It can't create new
  files or touch files that aren't open.
- `figma_run` executes whatever code it is given in that file. Use it with files you're willing
  to let an agent edit, and keep Cmd+Z / version history in mind.

## License

MIT
