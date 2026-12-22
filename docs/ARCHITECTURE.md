# Architecture

```
index.html ─ js/ (window.App, classic scripts)          the interface
   │  CSInterface-free: window.__adobe_cep__
   ├─ node/ (Node inside CEP)                            services
   │     bridge.js  ← HTTP MCP on 127.0.0.1 ←  claude / codex (child process)
   └─ jsx/ (ExtendScript, ES3)                           After Effects
```

No framework and no bundler. One package runs in After Effects 2020 (Chromium 61, Node 8.6) to 2026 (Chromium 99).

## A request

1. `js/core/agent.js` reads the context, calls `begin_run` with the scope, and starts the engine with the bridge URL.
2. The engine calls tools through the bridge. The URL carries the mode, so Chat and Plan are never offered a changing tool. `agent.js` checks the mode again.
3. `claim` asks the user when the permission settings or the tool need it.
4. `MA.call(name, argsJson, runId)` runs in After Effects. `jsx/host.jsx` checks the run and its scope, opens one undo group, and undoes the call if it fails half way.
5. The reply carries `before`, `rev` and `changed`. The panel counts undo steps and remembers the project revision.
6. `end_run` closes the scope. Late calls are refused.

**Undo all** sends `undo_steps {count, expect}`. If `app.project.revision` differs from `expect`, nothing is undone.

## Folders

| Path | Contents |
|---|---|
| `js/core/` | `env` (settings, services), `agent` (requests), `dom`, `strings`, `messages` (tool messages in the user's words), `markdown` (builds nodes, never HTML), `preview` |
| `js/shared/` | `library.js` (motions as data) and `motion.js` (settings to job). Used by the page, Node and tests |
| `js/ui/` | One file per view |
| `js/demo.js` | Browser stand-ins. Removed from the customer package |
| `jsx/` | `host` (tools, scope, undo), `context`, `motion` (runs library jobs), `quick`, `studio` (cursor, match cut, glass, grids, scene review) |
| `node/` | `bridge`, `engine-claude`, `engine-codex`, `tools` (definitions), `media`, `store`, `secrets`, `diagnostics`, `updater`, `license/`, `compat` |
| `config/product.json` | Version, channel, licence and update addresses |
| `prompts/`, `skills/` | System prompt and built-in skills |

A motion is data: channels, times and curves. The preview and After Effects read the same job, so the preview matches. `test/live/motions.js` measures this.

## Rules for old versions

- `jsx/`: ES3. No `JSON`, `forEach` or `trim`. Nested ternaries need parentheses.
- `js/`: no optional chaining, `Promise.finally`, `flat`, `matchAll`.
- `node/`: folders through `makeDir`, signatures through `verified` (`compat.js`).
- `css/`: `grid-gap`, `-webkit-margin-start` instead of `margin-inline-start`, no flex `gap`.
- A CEP page has `module` and `require`. Shared files detect the page by `document`.

`test/compat.js` checks these rules.

## Security

- The bridge listens on 127.0.0.1, random port, random token compared in constant time, exact Host, no Origin.
- Claude runs with its built-in tools off and only this MCP server. Codex runs in its read-only sandbox.
- The interface has a content security policy and never puts text into HTML.
- Project names, file contents and tool results are treated as data in the system prompt.
- The API key goes to the system's protected storage over stdin.
- `run_script` always asks and is refused outside the project scope. An approved script can do whatever After Effects scripting can.
