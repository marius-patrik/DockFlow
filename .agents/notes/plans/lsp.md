# LSP — plan & contract (editor + agents)

Status: slice 0+1 shipped 2026-12-27 (the maintainer approved native
MonacoLspClient + `vscode-languageserver-protocol` types). Decision
record: ADR-0031. Shipped: host/session/document registry,
push+pull diagnostics, TypeScript `tsc --lsp`, editor client +
definition opener, agent `lsp.*` read tools, `.dev/scripts/lsp-smoke.ts`.
Slice 2 shipped 2026-12-27: agent rename/prepareRename/codeActions/
applyCodeAction/format tools, applyEdit broker for editor-open buffers
(through Monaco, undoable) + documentChanges resource operations,
Problems panel. Slice 3 shipped 2026-12-27: tier-1 registry breadth
(16 servers: TypeScript, Biome, ESLint, JSON/HTML/CSS, Tailwind,
Pyright, Ruff, rust-analyzer, gopls, clangd, YAML, Taplo, Bash,
Marksman) with priority selection among resolvable servers, generic
resolution workspace-local -> managed -> bundled -> PATH, pinned
managed npm installs via explicit `lsp.install` (hint recipes for
native binaries), editor language map for the tier-1 primaries,
push-diagnostics wait. Slice 5 shipped 2026-12-27: Settings → Language Servers registry
browser (search, state/source/version, diagnostics totals, stderr
logs, explicit install, restart, new `lsp.stop` auto-MCP tool).
Problems panel. Slice 4 shipped 2026-12-27: SSH spawn (probe +
system OpenSSH stdio, project TypeScript >= 7 via node/bun or
typescript-language-server on the host, standard install locations
probed for non-login PATH), remote document read/write + applyEdit
broker, watched-files mtime polling, host-switch session teardown,
editor client reconnect per workspace root; live-verified against
a configured Mac (initialize/diagnostics/hover). Remaining: trust prompt, user-defined servers,
multi-server sessions, per-server settings schemas, progress UI,
remote managed installs, Windows desktop acceptance.

## Goal

Real language intelligence everywhere code appears, from one system:

- **Editor** (Code panel + every Monaco surface that edits code):
  diagnostics, completion, signature help, hover, definition /
  declaration / type-definition / implementation, references,
  document + workspace symbols, rename (prepare + cross-file),
  code actions / quick fixes, formatting (document / range / on-type /
  on-save), semantic tokens, inlay hints, folding, selection range,
  document highlight, links, colours, code lens, call + type
  hierarchy, linked editing.
- **Agents** (Chat, ACP agents, Assistant, external MCP clients): the
  same servers, same workspace state, through `lsp.*` tRPC procedures
  auto-projected as MCP tools (ADR-0028) — diagnostics after an edit,
  go-to-definition, find-references, rename, code actions, symbols,
  hover/type info, formatting. No bespoke per-agent plumbing.
- **Any host**: servers run where the code lives — Local or the
  selected SSH host (.agents/notes/plans/ssh-hosts.md) — so paths, toolchains,
  venvs and `node_modules` resolve exactly as on that machine.

## Principles

1. **One server-side LSP host** owns every language-server process.
   Editor and agents are two clients of it; they share processes,
   open-document state and the diagnostics cache, so an agent sees the
   editor's unsaved buffer and the editor sees agent edits.
2. **Server processing** (ADR-0017): language servers are heavy,
   stateful, filesystem-bound — they run server-side (or on the SSH
   host), never in the browser. The client renders Monaco providers.
3. **Final architecture first**: full LSP 3.17+ surface from slice 1
   (pull + push diagnostics, semantic tokens, inlay hints), not a
   completion-only interim.
4. **Ultracustomizable**: per-language/per-server settings, keybindings,
   theme-token mapping for semantic tokens, profile layers can restyle
   every LSP surface (squiggles, inlay hints, hover/suggest widgets
   already theme-derived via Monaco theme).
5. **No silent installs, no silent execution**: a language server is
   arbitrary code execution on the host. Installs and first runs are
   explicit, pinned, checksummed, host-access gated (below).

## Architecture

```
Monaco (Code panel, diff, SQL, source editors)
  │  native monaco.lsp.MonacoLspClient (already in monaco-editor 0.58)
  │  raw JSON-RPC over WebSocket  /api/lsp/ws?server=<id>&workspace=<id>
  ▼
Dockflow API server ── LSP host (packages/server/src/lsp/)
  │  session auth + host-access gate, initialize rewriting,
  │  document registry (refcounted didOpen/didChange/didClose),
  │  diagnostics cache (push + pull), request router, applyEdit broker
  ├── tRPC lsp.*  ──► MCP tools (agents) ──► same request router
  ▼
Language server process, stdio JSON-RPC (Content-Length framing)
  Local:  Bun.spawn in workspace root
  SSH:    ssh <host> -- <command>  (system OpenSSH, ssh-args.ts)
```

### Server host (`packages/server/src/lsp/`, one function per file)

- `registry.ts` — declarative server definitions (below).
- `resolve-server.ts` — pick definition + command for
  (language, workspace, host): workspace-local binary → managed
  install → PATH, in registry-defined order.
- `session-key.ts` / `sessions.ts` — one process per
  `(userId, hostId, workspaceRoot, serverId)`; refcounted by editor
  connections + agent calls; idle shutdown (default 10 min, setting);
  crash restart with backoff + state replay (re-open documents);
  stderr ring buffer surfaced in Settings → Language Servers.
- `spawn-server.ts` — local `Bun.spawn` stdio, or SSH stdio through
  system OpenSSH with the same argv discipline as `run-on-host`
  (BatchMode, alias, quoted remote command). Env allowlist + registry
  env; cwd = workspace root on that host.
- `jsonrpc.ts` — Content-Length framing, request/response correlation,
  cancellation (`$/cancelRequest`), progress (`$/progress` →
  status-bar element), server→client request handling.
- `initialize.ts` — the host performs `initialize` once per process
  with the union of editor + agent client capabilities, real
  `rootUri`/`workspaceFolders` on the target host, and per-server
  `initializationOptions` from settings. Editor connections attach to
  the already-initialized session; their `initialize` is answered
  from the cached result (capabilities filtered to what Monaco
  declared), so N editor tabs = 1 server process.
- `documents.ts` — open-document registry: URI, languageId, version,
  text, owner refcounts (editor tab / agent lease). Editor buffer is
  truth while open; agent reads see it; agent writes go through
  `applyEdit` (below) or `files.write` + `didChangeWatchedFiles`.
  Incremental sync when the server advertises it, full otherwise.
- `diagnostics.ts` — cache of `publishDiagnostics` + pull
  (`textDocument/diagnostic`, `workspace/diagnostic`) for servers
  that only pull (TypeScript 7 `tsc --lsp`); refresh on
  open/change/save and `workspace/diagnostic/refresh`. Feeds editor
  markers, Problems panel, status-bar counts, agent tools, context
  bus (`diagnostics` context kind).
- `apply-edit.ts` — broker for `workspace/applyEdit` and rename/code
  -action edits: open buffers edit in Monaco (undoable, dirty dot);
  closed files edit on the host with base-version check
  (async-ownership, ADR-0027); result reported back to the server.
- `configuration.ts` — answers `workspace/configuration` from
  settings (`lsp.servers.<id>.settings`), live-updated via
  `workspace/didChangeConfiguration` on settings change.
- `watched-files.ts` — `workspace/didChangeWatchedFiles` from the
  existing file watcher (local) / polling fallback (SSH, per
  ssh-hosts slice 2), filtered by server-registered watchers
  (`client/registerCapability`).

### Workspace + URI identity

- Workspace = active repo root on the selected host
  (`activeRepoRoot` today; host-aware per ssh-hosts routing), or the
  host default path. Multi-root: `workspaceFolders` = repo root +
  additional roots the user adds; one server process per root set.
- Document URIs are real `file://` URIs **on the target host** — the
  server process runs there, so no path translation. Monaco models
  adopt the same URI; switching host closes models/sessions for the
  old host (host switcher already invalidates host-bound queries).
- Untitled buffers: `untitled:` URI with languageId; servers that
  reject untitled get a scratch file under
  `<workspace>/.dockflow/untitled/<id>.<ext>` (gitignored by us),
  promoted to the real path on save-as.
- `.env*` and secret files: never sent to a language server
  (same refusal as files/ACP), plaintext highlighting only.

### Editor client

- **Monaco's native LSP client** (`monaco.lsp.MonacoLspClient`,
  shipped in the installed monaco-editor 0.58.0): registers
  completion, hover, definition/declaration/type-definition/
  implementation, references, rename, code actions, code lens,
  document/range/on-type formatting, document symbols, semantic
  tokens, inlay hints, folding, selection range, document highlight,
  links, signature help, colours; speaks raw JSON-RPC over a
  transport we supply (WebSocket to `/api/lsp/ws`).
- One client connection per (server, workspace) shared by all Monaco
  surfaces; models attach by languageId. Surfaces opt in by language:
  Code panel all languages; SQL console (SQL server), Document
  source (Markdown/LaTeX/Typst), Diagram (Mermaid), Settings JSON
  (JSON schema server) — same mechanism, no special cases.
- Monaco's built-in TS/JSON/CSS/HTML workers retire for languages
  with a real server (competing completions/diagnostics otherwise);
  they remain the fallback when no server is installed/enabled.
- UI around it, all through existing systems: Problems panel
  (secondary panel, omnibar + palette contributions, F8/Shift+F8),
  outline from document symbols, workspace-symbol search in omnibar
  (`#`), status-bar element (server state, diagnostics counts,
  progress), titlebar toolbar actions (format, rename, code action,
  restart server), context-menu contributions, rebindable
  keybindings (F12, Shift+F12, F2, Ctrl+., Shift+Alt+F, Ctrl+Space,
  Ctrl+Shift+Space), Settings → Language Servers (registry browser:
  detected/installed/version, install/update/remove, per-server
  settings JSON, logs, restart).
- Semantic-token colours map through the theme system
  (`--editor-semantic-*` vars, profile layers restyle); inlay-hint
  style/size are theme vars; diagnostics squiggle colours already
  theme-derived.

### Agents: `lsp.*` tRPC → MCP

Host-access gated like `files.*`; auto-projected as
`dockflow_lsp_*` MCP tools; ACP agents receive them via the existing
`mcpServers` wiring; Chat via meta-tools; Assistant via bridge. Tools are
position-based and return compact, capped, structured results
(paths relative to workspace, 0-based line/character, snippets):

- `lsp.servers` — registry + per-workspace state (running, version,
  capabilities summary, diagnostics totals).
- `lsp.diagnostics { path? }` — workspace or file diagnostics
  (severity filter, cap + counts); the post-edit check agents run.
- `lsp.hover`, `lsp.definition`, `lsp.references`,
  `lsp.implementation`, `lsp.typeDefinition` `{ path, line, character }`.
- `lsp.symbols { path }` / `lsp.workspaceSymbols { query }`.
- `lsp.completion { path, line, character }` (capped, for agents
  writing code in unfamiliar APIs).
- `lsp.rename { path, line, character, newName, dryRun }` — returns
  the WorkspaceEdit; `dryRun` default true for agents, apply goes
  through apply-edit broker + confirmation gate class (write).
- `lsp.codeActions { path, range?, kinds? }` +
  `lsp.applyCodeAction { id }` (resolve + apply, gated).
- `lsp.format { path, range? }` — returns edits or applies.
- `lsp.callHierarchy` / `lsp.typeHierarchy { path, line, character, direction }`.
- `lsp.restart { serverId }`, `lsp.install { serverId }` (gated:
  installs are code execution; confirmation token via MCP gate).

Agent document access: tools open documents on demand under an agent
lease (text from editor buffer if open, else host disk), keep them
warm for the session, and pull fresh diagnostics after
`files.write`/applyEdit before answering `lsp.diagnostics` — the
"edit → diagnostics → fix" loop with no editor open.

## Server registry + install

Declarative entries in `packages/server/src/lsp/registry.ts` (data, not code
paths): `id`, display name, languages + extensions, root markers,
command candidates, version probe, install recipes per platform,
default settings + settings schema, env, capability quirks
(pull-diagnostics, untitled support). User-defined servers in
Settings (command + languages + root markers + settings JSON) use
the same entry shape.

Resolution order per workspace/host: workspace-local
(`node_modules/.bin`, `.venv/bin`, …) → Dockflow-managed install →
PATH. Managed installs live in
`data/language-servers/<hostId>/<serverId>/<version>/` (on the SSH
host: `~/.local/share/dockflow/language-servers/…`), pinned version
+ checksum, installed only on explicit user/agent-confirmed action,
updated through the same flow (Renovate-style cooldown for pins).

Tier 1 registry (slice order):

| Server | Languages | Install recipe |
|---|---|---|
| TypeScript: `tsc --lsp --stdio` (TS ≥ 7, project-local) / `typescript-language-server` (TS ≤ 6) | TS/JS/TSX/JSX | project `typescript` dep; managed `typescript-language-server` + TS 6 sidecar for old projects |
| Biome (`biome lsp-proxy`) | JS/TS/JSON/CSS | already a Dockflow dependency; workspace-local preferred |
| `vscode-langservers-extracted` | JSON/HTML/CSS/SCSS | managed bun/npm package |
| Pyright + Ruff | Python | managed npm `pyright`; `ruff server` binary release |
| rust-analyzer | Rust | rustup component / GitHub release binary |
| gopls | Go | `go install golang.org/x/tools/gopls@<pin>` |
| clangd | C/C++/ObjC | system package hint / LLVM release |
| yaml-language-server, Taplo, bash-language-server, Marksman | YAML, TOML, shell, Markdown | managed npm / release binaries |
| Tailwind CSS, ESLint (vscode-eslint) | CSS/HTML/JSX, JS/TS lint | managed npm; workspace config respected |

Tier 2 (registry entries as demand appears): SQL, Docker, Prisma,
Vue/Svelte/Astro, Java (jdtls), C# (Roslyn), Swift (sourcekit-lsp),
Zig (zls), Lua, PHP (phpactor), Ruby (ruby-lsp), Typst (tinymist),
LaTeX (texlab), Mermaid, KiCad/PCB + CAD DSLs if servers exist.

TypeScript note: TS 7 dropped `tsserver.js`, so
`typescript-language-server` cannot serve TS 7 projects; TS 7's own
`tsc --lsp --stdio` is the server, and it reports diagnostics by
pull only — the host's pull-diagnostics support exists for this.
Dockflow itself is on TypeScript 7.1.2, so slice 1 proves this path
on our own repo. The registry picks per workspace by the project's
own `typescript` version; exactly one TS server per workspace.

## Settings (settings.json, per-profile aware)

`lsp.enabled`, `lsp.autoStart` (on first matching file / manual),
`lsp.idleShutdownMinutes`, `lsp.diagnostics.*` (severity floor,
problems panel, status counts), `editor.inlayHints`,
`editor.semanticHighlighting`, `editor.formatOnSave` (exists —
routes to LSP formatter), `lsp.servers.<id>.{enabled,command,args,settings,env}`
overrides. Server settings pass through `workspace/configuration`
verbatim, so full server-specific customisation works.

## Security + trust

- Host-access gate on every `lsp.*` procedure and the WS upgrade;
  session auth identical to terminal WS.
- Language servers execute workspace code indirectly (build scripts,
  plugins, `tsconfig` references): first start in a workspace asks
  once (trust prompt, remembered per user+host+workspace), same
  spirit as VS Code workspace trust. Agent-initiated start uses the
  MCP confirmation gate.
- Installs: pinned versions, checksum verification, explicit
  confirmation, no `curl | sh` recipes; recipes are argv templates.
- Server→client requests are allowlisted (`applyEdit`,
  `configuration`, `registerCapability`, `workDoneProgress/create`,
  `showMessage`/`showDocument` → Dockflow UI); `workspace/executeCommand`
  from code actions runs on the host only through the gated path.
  Monaco `allowedLocalCommands` stays empty beyond safe defaults.
- Caps everywhere: message size, diagnostics per file/workspace,
  completion items, references/symbols results, stderr ring buffer,
  per-server CPU/memory watchdog (kill + report, never wedge API).
- `.env*` never opened into a server; diagnostics/snippets in agent
  results pass the context-bus sensitive-exclusion rules.

## Performance

- Lazy start on first matching file/agent call; warm reuse across
  tabs and agents; idle shutdown frees memory (rust-analyzer/tsc are
  the big ones — one process per workspace+server, shared).
- Latency budget: completion/hover are interactive — WS proxy adds
  one localhost hop; no tRPC on the editor path. Agent tools cap and
  paginate results for context economy.
- Bundle: native Monaco client is already in monaco-editor; lazy-load
  the LSP client chunk on first code file (perf budget gate).

## Dependency options (for the maintainer)

**Editor client**

1. **Monaco native `MonacoLspClient` (recommended)** — zero new
   dependencies (in installed monaco-editor 0.58.0, verified:
   registers 21 providers incl. semantic tokens + inlay hints),
   official Microsoft path, raw JSON-RPC transport we control.
   Risk: young API, no public subpath export yet (import via root
   `monaco.lsp` namespace; watch bundle — root entry also registers
   TS language feature, needs tree-shaking check in slice 1).
2. `monaco-languageclient` (TypeFox) + `@codingame/monaco-vscode-api`
   — mature, full VS Code API emulation, but a large version-locked
   triple (monaco ↔ languageclient ↔ vscode-api) and a VS Code
   service layer fighting Dockflow theming/tabs; tens of MB.
3. Hand-rolled Monaco providers over `vscode-languageserver-protocol`
   types — full control, but we re-implement conversion for every
   feature (rename edits, semantic-token delta decoding, completion
   resolve…) — exactly the throwaway work final-architecture-first
   forbids.

**Server-side protocol types/framing**

1. **Hand-rolled framing + `vscode-languageserver-protocol` types
   only (recommended)** — framing is ~100 lines (Content-Length +
   JSON-RPC correlation); types package is the canonical LSP schema.
   One small dependency, no runtime framework opinions.
2. `vscode-jsonrpc` + `vscode-languageserver` — official, but built
   for writing servers in Node; heavier, and we are a proxy/host,
   not a server.
3. Fully hand-rolled types — drift from spec, rejected.

**Language servers themselves**: external processes from the
registry (above), never bundled into the Dockflow binary; managed
installs pinned + checksummed. No dependency decision needed beyond
approving the tier-1 list and install-on-demand model.

## Slices

0. **Contract + spike** (this plan/ADR; verify native client bundle
   behaviour + `tsc --lsp` against this repo headless).
1. **Host + TypeScript**: session manager, WS proxy, document
   registry, diagnostics cache (push+pull), Monaco client wiring in
   Code panel, Problems panel + status element, Settings → Language
   Servers (detect/install/restart/logs), `lsp.*` agent tools for
   diagnostics/hover/definition/references/symbols. Acceptance:
   Dockflow repo TS file shows real diagnostics/completion/hover/
   definition; agent `dockflow_lsp_diagnostics` after an edit
   returns the new error; headless screenshot + smoke script.
2. **Full editor surface**: rename, code actions, formatting
   (+on-save), semantic tokens + theme vars, inlay hints, call/type
   hierarchy, workspace symbols in omnibar, keybindings/toolbar/
   context-menu contributions; agent rename/codeActions/format.
3. **Registry breadth**: tier-1 servers + managed installs +
   user-defined servers; SQL/Markdown/JSON surfaces opt in.
4. **SSH hosts** (shipped, Mac-verified): spawn over SSH, watched
   -files polling, host-switch session teardown. Remote managed
   installs ride slice 3; desktop (Windows) acceptance pending a
   POSIX shell + TypeScript server there.
5. **Polish/parity** (Settings → Language Servers shipped): VS Code parity boxes (IntelliSense section),
   trust prompt UX, progress UI, per-server settings schemas in
   Settings UI, frozen acceptance tests per server.

## Verification

- `.dev/scripts/lsp-smoke.ts`: spawn host against a fixture workspace +
  TS server, assert initialize/diagnostics/definition/rename edits;
  mock language server (scripted JSON-RPC) for deterministic
  protocol tests (framing, cancellation, applyEdit, pull diagnostics).
- Headless editor test: open fixture, assert markers + completion
  widget + hover; screenshot.
- Agent test: MCP tool calls for diagnostics/definition/rename
  dry-run against fixture.
- Perf budget: LSP client chunk lazy, initial bundle unchanged.
