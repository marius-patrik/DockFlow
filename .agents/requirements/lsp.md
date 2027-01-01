---
title: LSP requirements
status: implemented (slices 0-5), remainder excluded for step 3
updated: 2026-12-30
# req:lsp-0001
---

# LSP — language intelligence for editor and agents <!-- req:lsp-0002 -->

Step 2 of the plans conversion (2026-12-30, base `origin/dev` <!-- req:lsp-0003 -->
`e27992a78`): the exact requirements from `.agents/requirements/lsp.md`,
deduplicated against [`editor.md`](editor.md) and
[`problems.md`](problems.md), which keep their panel contracts and
link here for the host contract. The plan file is unchanged by this
step; deleting it and owning the remainder in an issue is step 3
(the step-1 inventory found no dedicated LSP issue). Status is
checked against code at that base, not live-verified here beyond
the verification record quoted. Decision record: ADR-0031
(native MonacoLspClient + `vscode-languageserver-protocol` types,
approved by the maintainer).

## Status <!-- req:lsp-0004 -->

Slices 0–5 shipped 2026-12-27 per the source plan: host/session/ <!-- req:lsp-0005 -->
document registry, push+pull diagnostics, TypeScript `tsc --lsp`,
editor client + definition opener, agent `lsp.*` read tools,
`.dev/scripts/lsp-smoke.ts` (slice 0+1); agent rename/prepareRename/
codeActions/applyCodeAction/format, applyEdit broker for editor-open
buffers (through Monaco, undoable) + documentChanges resource
operations, Problems panel (slice 2); tier-1 registry breadth (16
servers) with priority selection, generic resolution
workspace-local → managed → bundled → PATH, pinned managed npm
installs via explicit `lsp.install` (hint recipes for native
binaries), editor language map, push-diagnostics wait (slice 3);
SSH spawn (probe + system OpenSSH stdio, project TypeScript ≥ 7 via
node/bun or typescript-language-server on the host, standard install
locations probed for non-login PATH), remote document read/write +
applyEdit broker, watched-files mtime polling, host-switch session
teardown, editor client reconnect per workspace root, live-verified
against a configured Mac (initialize/diagnostics/hover) (slice 4);
Settings → Language Servers registry browser (search,
state/source/version, diagnostics totals, stderr logs, explicit
install, restart, `lsp.stop`) (slice 5). The remainder is excluded
in the last section, not a current requirement.

## Purpose and principles <!-- req:lsp-0006 -->

Real language intelligence everywhere code appears, from one system: <!-- req:lsp-0007 -->
the editor (Code panel + every Monaco surface that edits code) and
agents (Chat, ACP agents, Assistant, external MCP clients) share the
same servers, workspace state, open-document state and diagnostics
cache, on the host where the code lives (local or the selected SSH
host).

1. One server-side LSP host owns every language-server process; <!-- req:lsp-0008 -->
   editor and agents are two clients of it, so an agent sees the
   editor's unsaved buffer and the editor sees agent edits.
2. Server processing: language servers run server-side (or on the <!-- req:lsp-0009 -->
   SSH host), never in the browser; the client renders Monaco
   providers.
3. Full LSP 3.17+ surface (pull + push diagnostics, semantic <!-- req:lsp-0010 -->
   tokens, inlay hints), not a completion-only interim. Editor
   surface: diagnostics, completion, signature help, hover,
   definition/declaration/type-definition/implementation,
   references, document + workspace symbols, rename (prepare +
   cross-file), code actions/quick fixes, formatting (document/
   range/on-type/on-save), semantic tokens, inlay hints, folding,
   selection range, document highlight, links, colours, code lens,
   call + type hierarchy, linked editing.
4. Ultracustomizable: per-language/per-server settings, keybindings, <!-- req:lsp-0011 -->
   theme-token mapping for semantic tokens, profile layers restyle
   every LSP surface.
5. No silent installs, no silent execution: a language server is <!-- req:lsp-0012 -->
   arbitrary code execution; installs and first runs are explicit,
   pinned, checksummed, host-access gated.

## Architecture <!-- req:lsp-0013 -->

<!-- req:lsp-0014 -->

```
Monaco (Code panel, diff, SQL, source editors)
  │  native monaco.lsp.MonacoLspClient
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
  SSH:    ssh <host> -- <command>  (system OpenSSH)
```

Server host (`packages/server/src/lsp/`, one function per file): <!-- req:lsp-0015 -->
`registry.ts` declarative server definitions; `resolve-server.ts`
picks definition + command for (language, workspace, host) in
registry order; sessions are one process per
`(userId, hostId, workspaceRoot, serverId)`, refcounted by editor
connections + agent calls, idle shutdown (default 10 min, setting),
crash restart with backoff + state replay (re-open documents),
stderr ring buffer surfaced in Settings → Language Servers;
`spawn-server.ts` local `Bun.spawn` stdio or SSH stdio through
system OpenSSH (BatchMode, alias, quoted remote command), env
allowlist + registry env, cwd = workspace root on that host;
`jsonrpc.ts` Content-Length framing, correlation, cancellation
(`$/cancelRequest`), progress (`$/progress`), server→client request
handling; `initialize.ts` performs `initialize` once per process
with the union of editor + agent capabilities, real
`rootUri`/`workspaceFolders` on the target host and per-server
`initializationOptions` from settings — editor connections attach to
the initialized session and their `initialize` is answered from the
cached result filtered to what Monaco declared, so N editor tabs =
1 server process; `documents.ts` open-document registry (URI,
languageId, version, text, owner refcounts), editor buffer is truth
while open, incremental sync when advertised else full;
`diagnostics.ts` cache of `publishDiagnostics` + pull
(`textDocument/diagnostic`, `workspace/diagnostic`) refreshed on
open/change/save and `workspace/diagnostic/refresh`, feeding editor
markers, Problems panel, status-bar counts, agent tools and the
context bus; `apply-edit.ts` broker for `workspace/applyEdit` and
rename/code-action edits (open buffers edit in Monaco undoable with
dirty dot; closed files edit on the host with base-version check);
`configuration.ts` answers `workspace/configuration` from settings
(`lsp.servers.<id>.settings`), live-updated via
`workspace/didChangeConfiguration`; `watched-files.ts` forwards
`workspace/didChangeWatchedFiles` from the file watcher (local) /
polling fallback (SSH), filtered by server-registered watchers.

Workspace and URI identity: workspace is the active repo root on the <!-- req:lsp-0016 -->
selected host or the host default path; multi-root
`workspaceFolders` = repo root + added roots, one server process
per root set. Document URIs are real `file://` URIs on the target
host (no path translation); Monaco models adopt the same URI;
switching host closes models/sessions for the old host. Untitled
buffers use `untitled:` URIs, with a scratch file under
`<workspace>/.dockflow/untitled/<id>.<ext>` for servers that reject
untitled, promoted on save-as. `.env*` and secret files are never
sent to a language server; plaintext highlighting only.

## Editor client <!-- req:lsp-0017 -->

Monaco's native LSP client (`monaco.lsp.MonacoLspClient` in <!-- req:lsp-0018 -->
monaco-editor 0.58) registers completion, hover,
definition/declaration/type-definition/implementation, references,
rename, code actions, code lens, document/range/on-type formatting,
document symbols, semantic tokens, inlay hints, folding, selection
range, document highlight, links, signature help and colours over
raw JSON-RPC on a WebSocket transport to `/api/lsp/ws`. One client
connection per (server, workspace) is shared by all Monaco surfaces;
models attach by languageId; surfaces opt in by language (Code panel
all languages; SQL console, Document source, Diagram, Settings JSON
by the same mechanism). Monaco's built-in TS/JSON/CSS/HTML workers
retire for languages with a real server and remain the fallback when
no server is installed/enabled. Surrounding UI goes through existing
systems: Problems panel (F8/Shift+F8), outline from document
symbols, workspace-symbol search in omnibar (`#`), status-bar
element (server state, diagnostics counts, progress), titlebar
toolbar actions, context-menu contributions, rebindable keybindings
(F12, Shift+F12, F2, Ctrl+., Shift+Alt+F, Ctrl+Space,
Ctrl+Shift+Space), Settings → Language Servers (registry browser:
detected/installed/version, install/update/remove, per-server
settings JSON, logs, restart). Semantic-token colours map through
`--editor-semantic-*` theme vars; inlay-hint style/size are theme
vars; squiggle colours are theme-derived.

## Agents: `lsp.*` tRPC to MCP <!-- req:lsp-0019 -->

Host-access gated like `files.*`; auto-projected as <!-- req:lsp-0020 -->
`dockflow_lsp_*` MCP tools (ADR-0028); ACP agents via `mcpServers`
wiring, Chat via meta-tools, Assistant via bridge. Tools are
position-based and return compact, capped, structured results
(workspace-relative paths, 0-based line/character, snippets):
`lsp.servers` (registry + per-workspace state),
`lsp.diagnostics {path?}` (severity filter, cap + counts),
`lsp.hover`, `lsp.definition`, `lsp.references`,
`lsp.implementation`, `lsp.typeDefinition`,
`lsp.symbols {path}` / `lsp.workspaceSymbols {query}`,
`lsp.completion` (capped), `lsp.rename {path, line, character,
newName, dryRun}` (dryRun default true for agents; apply through
the apply-edit broker + write confirmation gate),
`lsp.codeActions` + `lsp.applyCodeAction` (resolve + apply, gated),
`lsp.format {path, range?}`, `lsp.callHierarchy` /
`lsp.typeHierarchy`, `lsp.restart {serverId}`,
`lsp.install {serverId}` (gated; installs are code execution),
`lsp.stop`. Agent document access opens documents on demand under
an agent lease (editor buffer if open, else host disk), keeps them
warm for the session, and pulls fresh diagnostics after
`files.write`/applyEdit before answering `lsp.diagnostics`.

## Registry, resolution and installs <!-- req:lsp-0021 -->

Declarative entries in `packages/server/src/lsp/registry.ts` (data, <!-- req:lsp-0022 -->
not code paths): `id`, display name, languages + extensions, root
markers, command candidates, version probe, install recipes per
platform, default settings + settings schema, env, capability
quirks (pull-diagnostics, untitled support). Resolution order per
workspace/host: workspace-local (`node_modules/.bin`, `.venv/bin`,
…) → Dockflow-managed install → bundled → PATH. Managed installs
live in `data/language-servers/<hostId>/<serverId>/<version>/` (SSH
host: `~/.local/share/dockflow/language-servers/…`), pinned version
+ checksum, installed only on explicit user/agent-confirmed action. <!-- req:lsp-0023 -->

Tier 1 (16 servers in code): TypeScript (`tsc --lsp --stdio` for <!-- req:lsp-0024 -->
TS ≥ 7 project-local, `typescript-language-server` for TS ≤ 6;
exactly one TS server per workspace, picked by the project's own
`typescript` version — TS 7 dropped `tsserver.js` and reports
diagnostics by pull only, which the host's pull support exists
for), Biome (`biome lsp-proxy`), ESLint, JSON, HTML, CSS
(`vscode-langservers-extracted`), Tailwind CSS, Pyright, Ruff
(`ruff server`), rust-analyzer, gopls, clangd, YAML
(yaml-language-server), Taplo, Bash (bash-language-server), Marksman.
Install recipes: project dependency or managed pinned npm package
where applicable, hint recipes for native binaries (rustup/GitHub
release, `go install …@<pin>`, system package/LLVM release).

Settings (per-profile aware): `lsp.enabled`, `lsp.autoStart`, <!-- req:lsp-0025 -->
`lsp.idleShutdownMinutes`, `lsp.diagnostics.*` (severity floor,
problems panel, status counts), `editor.inlayHints`,
`editor.semanticHighlighting`, `editor.formatOnSave` (routes to the
LSP formatter), `lsp.servers.<id>.{enabled,command,args,settings,env}`
overrides; server settings pass through `workspace/configuration`
verbatim.

## Security, trust and performance <!-- req:lsp-0026 -->

Host-access gate on every `lsp.*` procedure and the WS upgrade; <!-- req:lsp-0027 -->
session auth identical to terminal WS. Installs: pinned versions,
checksum verification, explicit confirmation, no `curl | sh`
recipes; recipes are argv templates. Server→client requests are
allowlisted (`applyEdit`, `configuration`, `registerCapability`,
`workDoneProgress/create`, `showMessage`/`showDocument` to Dockflow
UI); `workspace/executeCommand` from code actions runs on the host
only through the gated path; Monaco `allowedLocalCommands` stays
empty beyond safe defaults. Caps everywhere: message size,
diagnostics per file/workspace, completion items,
references/symbols results, stderr ring buffer, per-server
CPU/memory watchdog (kill + report, never wedge the API). `.env*`
never opened into a server; agent diagnostics/snippets pass the
context-bus sensitive-exclusion rules. Lazy start on first matching
file/agent call, warm reuse across tabs and agents, idle shutdown;
completion/hover stay interactive (one localhost WS hop, no tRPC on
the editor path); agent tools cap and paginate; the LSP client
chunk lazy-loads on first code file so the initial bundle is
unchanged. Dependency decisions recorded: Monaco native client over
`monaco-languageclient`/`@codingame/monaco-vscode-api` and over
hand-rolled providers; hand-rolled framing +
`vscode-languageserver-protocol` types only on the server; language
servers are external processes from the registry, never bundled
into the Dockflow binary.

## Verification <!-- req:lsp-0028 -->

`.dev/scripts/lsp-smoke.ts` spawns the host against a fixture <!-- req:lsp-0029 -->
workspace + TS server and asserts initialize/diagnostics/definition/
rename edits, with a mock language server for deterministic protocol
tests (framing, cancellation, applyEdit, pull diagnostics); headless
editor test asserts markers + completion widget + hover with
screenshot; agent test calls MCP tools for diagnostics/definition/
rename dry-run against the fixture; perf budget: LSP client chunk
lazy, initial bundle unchanged. Slice acceptance (historical):
Dockflow repo TS file shows real diagnostics/completion/hover/
definition and agent `dockflow_lsp_diagnostics` after an edit
returns the new error.

## Links <!-- req:lsp-0030 -->

- Requirements: [`editor.md`](editor.md), [`problems.md`](problems.md), <!-- req:lsp-0031 -->
  [`vscode.md`](vscode.md) §21 (parity slice only)
- Decisions: [ADR-0031](../decisions/0031-lsp-host-editor-and-agents.md), <!-- req:lsp-0032 -->
  [ADR-0028](../decisions/0028-entire-app-api-as-mcp.md)

## Excluded future remainder for step 3 <!-- req:lsp-0033 -->

Not current requirements; step 3 owns these in a proper issue <!-- req:lsp-0034 -->
(full plan + acceptance + progress, shipped slices above as
progress): trust prompt (first start in a workspace asks once,
remembered per user+host+workspace; agent-initiated start uses the
MCP confirmation gate — the security requirement above states the
gate, the prompt UX is the remainder), user-defined servers in
Settings (command + languages + root markers + settings JSON, same
entry shape), multi-server sessions, per-server settings schemas in
Settings UI, progress UI, remote managed installs, Windows desktop
acceptance (pending a POSIX shell + TypeScript server there),
tier-2 registry breadth as demand appears (SQL, Docker, Prisma,
Vue/Svelte/Astro, Java jdtls, C# Roslyn, Swift sourcekit-lsp, Zig
zls, Lua, PHP phpactor, Ruby ruby-lsp, Typst tinymist, LaTeX texlab,
Mermaid, KiCad/PCB + CAD DSLs if servers exist), VS Code parity
IntelliSense boxes, and frozen acceptance tests per server.
