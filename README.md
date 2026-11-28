# figmastick

Let Claude **build and edit the Figma file you have open**, then look at the result and fix it
itself.

You describe what you want ("make a pricing page with three cards"). Claude writes
[Figma Plugin API](https://www.figma.com/plugin-docs/) code, the **Claude Bridge** plugin runs it
in your open file, and Claude takes a screenshot to check its own work. Every step shows up in the
plugin window and can be undone with one ⌘Z.

## Requirements

- **Figma Desktop** (macOS or Windows). Development plugins don't run in the browser version.
- **Python 3.9 or newer.** Check with `python3 --version`. No packages to install.
- **An MCP client:** [Claude Code](https://claude.com/claude-code), Claude Desktop, Cursor, or similar.
- **git**, to download the repository.

## Quick start

### 1. Download

```bash
git clone https://github.com/Glunderrr/figmastick.git ~/figmastick
```

### 2. Add the plugin to Figma (once)

Figma Desktop → **Plugins → Development → Import plugin from manifest…** → choose
`~/figmastick/plugin/manifest.json`.

### 3. Connect Claude (once)

**Claude Code**, as a plugin (MCP server plus a skill that teaches Claude the Plugin API pitfalls):

```
/plugin marketplace add Glunderrr/figmastick
/plugin install figmastick@figmastick
```

Or only the MCP server:

```bash
claude mcp add figmastick -s user -- python3 ~/figmastick/mcp_server.py
```

**Claude Desktop / Cursor / other clients**: add this to `claude_desktop_config.json` or
`~/.cursor/mcp.json` (use your full path), then restart the app:

```json
{
  "mcpServers": {
    "figmastick": {
      "command": "python3",
      "args": ["/Users/<you>/figmastick/mcp_server.py"]
    }
  }
}
```

### 4. Check

Start a **new** Claude Code session and run `/mcp`: `figmastick` should be listed as connected.
The client starts the bridge by itself. Nothing has to be kept running in a terminal.

## Everyday use

1. Open the file you want to work on in Figma Desktop.
2. Run **Plugins → Development → Claude Bridge** and keep its window open.
3. Ask Claude, for example: *"Using figmastick, make a pricing page with three cards on a new page,
   then screenshot it and fix anything that looks off."*
4. Watch the plugin window. Not happy with a step? Press **⌘Z** (Ctrl+Z): each step Claude takes
   is a single undo.
5. Close the plugin window when you're done. Temporary screenshots are deleted automatically.

## The plugin window

| You see | Meaning |
|---|---|
| **Waiting for Claude** (grey) | The plugin is open, but no Claude session has used it yet. It connects by itself. |
| **Connected** (green) | Claude can edit this file. |
| **Working** (blue) | Claude is running a step. The title says what it is doing. |
| **Paused** (yellow) | You pressed **Pause**. Claude can't change anything until you press **Resume**. |

Below the status, **Activity** lists every step Claude took:

- a plain-language name, such as *"Create 3 pricing cards"*;
- what happened: *"27 layers added · 1 layer changed"*, or *"No changes to the file"* when Claude
  only looked (screenshots, reading layers);
- **Show** selects those layers and zooms to them, even on another page;
- failed steps are red. Claude sees the error and usually fixes it on the next step.

## Troubleshooting

| Problem | Fix |
|---|---|
| Claude says *plugin not connected* | Open the file in Figma Desktop and run **Claude Bridge**. Its window must stay open. |
| Claude says *paused by the designer* | Press **Resume** in the plugin window. |
| Claude doesn't have the `figma_*` tools | Start a new session (not a resumed one) and check `/mcp`. |
| The plugin window stays on *Waiting for Claude* | Normal until Claude makes its first call. If it stays there after that, run `~/figmastick/figma status`. |
| Port 3055 is busy | Something else uses it. Stop it, or see *How it works* for changing the port. |

## Where files go

- **Exports you ask for** (*"export this as PNG"*): `~/.figmastick/out/`, kept until you delete them.
- **Screenshots Claude takes to check its work**: `~/.figmastick/shots/`, deleted when the plugin
  window closes.
- Nothing is written into the repository, and nothing leaves your machine.

## Tools

| Tool | What it does |
|---|---|
| `figma_status` | Is the plugin connected, which file/page is open |
| `figma_run` | Run Plugin API JS (`figma` and helpers `h` in scope), return JSON; exported PNGs shown inline |
| `figma_tree` | Layer tree of the page or a node |
| `figma_screenshot` | PNG of a node or the selection, returned as an image |
| `figma_export` | Save a node as PNG / JPG / SVG / PDF |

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

```
Claude ──MCP──▶ mcp_server.py ──HTTP──▶ local server ◀──poll── Claude Bridge plugin ──▶ your Figma file
  ◀─────────── JSON + screenshots ◀──────────────────────────── results ◀──────────────────┘
```

- `plugin/ui.html`: the plugin window, and the only part of a Figma plugin allowed to use the
  network. It polls `GET /next` for jobs, posts results back and shows the activity list.
- `plugin/code.js`: runs each job as an `AsyncFunction(figma, h)` and commits it as one undo step.
- `figmastick.py`: the job server (queue, ack and re-delivery of jobs lost on a dead poll,
  timeouts) plus the client library.
- `mcp_server.py` / `figma`: two front ends to the same client.

- **Zero dependencies.** Python 3.9+ stdlib, no npm, no WebSocket server, no build step.
- **Local only.** The server listens on 127.0.0.1, rejects foreign `Host` headers, and runs code
  only for callers holding the secret in `~/.figmastick/token`. The plugin's manifest allows
  network access to `localhost:3055` and nothing else.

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
