# Editor and search tabs (dynamic) — requirements <!-- req:editor-0001 -->

Status: done (PRD §5.2, §5). Dynamic tabs, not registry panels: <!-- req:editor-0002 -->
per-file editor tabs `editor:<path>` (component `editor-file`,
`packages/client/src/panels/EditorPanel.tsx`) and search editors `search:<id>`
(component `search-editor`, `plugins/explorer/components/SearchEditorPanel.tsx`),
resolved by id prefix in `packages/client/src/lib/layout/panel-registry.ts`. The
VS Code parity checklist
[`vscode.md`](vscode.md) still
carries open boxes; parity work is deferred behind the
client-working freeze.

## Purpose <!-- req:editor-0003 -->

Code editing and workspace search as first-class Dockview tabs: one <!-- req:editor-0004 -->
tab per file, one tab per saved search, dockable, splittable and
restorable like every panel, with language intelligence and search
processing on the server.

## Behaviour <!-- req:editor-0005 -->

- Monaco per file with dirty indication, untitled buffers with <!-- req:editor-0006 -->
  save-as, save via the File menu and Cmd+S, breadcrumbs, and
  outline/symbol search through the omnibar. Closing a dirty tab
  confirms first (configurable).
- A server-side language-server host per workspace serves the editor <!-- req:editor-0007 -->
  (diagnostics, completion, hover, definition, rename, code actions,
  formatting, Problems panel) and agents (the same operations as MCP
  tools, including server install). Tier-1 registry of 16 servers
  (TypeScript, Biome, ESLint, JSON/HTML/CSS, Tailwind, Pyright,
  Ruff, rust-analyzer, gopls, clangd, YAML, Taplo, Bash, Marksman),
  resolved workspace-local, then managed pinned install, then
  bundled, then PATH. Preferences → Language Servers browses the
  registry with state/source/version, diagnostics totals, logs,
  explicit install, restart and stop.
- Search editor: a search as an editor tab — editable query, <!-- req:editor-0008 -->
  case/word/regex toggles, include/exclude globs, context lines,
  rerun, grouped results with context; clicking a match opens the
  file with the match selected and decorated. Opened from the Search
  view and the `search.open-editor` command.
- Tools live in the global toolbar (focused-target actions first), <!-- req:editor-0009 -->
  menus, keybindings, context menu and omnibar contributions; tabs
  carry content only. App search inputs follow their own preference,
  separate from the omnibar.
- Monaco chrome, syntax and widgets derive from the shell palette <!-- req:editor-0010 -->
  plus per-profile editor variables, with shared editor options
  (font/density/motion) on every Monaco surface.

## API / data <!-- req:editor-0011 -->

- tRPC routers `files` (read/write/search, ripgrep-backed, path- <!-- req:editor-0012 -->
  traversal and symlink guards, `.env` refused except
  `.env.example`) and `lsp` (`packages/server/src/lsp/router`), session-gated
  and owner-scoped; procedures auto-project as MCP tools, and agent
  edits apply through Monaco as undoable workspace edits.
- Tab identity is the id: `editor:<path>` carries the path in <!-- req:editor-0013 -->
  Dockview params, so saved layouts restore open files; the legacy
  `editor` id is the untitled-buffer surface. Search spec persists
  in Dockview params plus a per-tab localStorage mirror
  (`dockflow-search-editor:<id>`); a corrupt mirror falls back to
  the params.
- File content is the workspace on the server; unsaved buffers live <!-- req:editor-0014 -->
  in the client until save, with dirty state visible on the tab.

## Configuration <!-- req:editor-0015 -->

- `settings.yaml` Editor section (`editor.*` keys) plus `workbench.*` <!-- req:editor-0016 -->
  tab behaviour, `search.*` (including `search.maxResults`),
  `files.*`, `breadcrumbs.*` and `lsp.*`; profile layers supply
  defaults, user choices override.
- `general.panelToolbar` and `general.appSearchInputs` govern <!-- req:editor-0017 -->
  toolbar and search-input placement for these tabs like every
  panel. Every key has a live consumer.

## Invariants <!-- req:editor-0018 -->

- One tab per file path: reopening a file focuses its tab; the same <!-- req:editor-0019 -->
  path never forks into two buffers with diverging dirty state.
- Diagnostics shown in the editor and the Problems panel come from <!-- req:editor-0020 -->
  the same language-server host agents query.
- Search runs server-side with the spec the tab shows; results open <!-- req:editor-0021 -->
  files at the exact match.
- Layout restore is fail-soft: a missing file or corrupt spec <!-- req:editor-0022 -->
  degrades that tab, never the shell. Panel failure stays inside
  its error boundary.

## Verification <!-- req:editor-0023 -->

- `.dev/scripts/lsp-smoke.ts` and `.dev/scripts/monaco-theme-smoke.ts` <!-- req:editor-0024 -->
  exercise the host, editor client and theming; unit tests run
  under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders editor tabs with a clean <!-- req:editor-0025 -->
  console; UI changes carry screenshots.

## Links <!-- req:editor-0026 -->

- PRD §5.2, §5.21: [`../../PRD.md`](../PRD.md) <!-- req:editor-0027 -->
- Requirements: [`vscode.md`](vscode.md) <!-- req:editor-0028 -->
- Plans: [`../plans/lsp.md`](../plans/lsp.md), <!-- req:editor-0029 -->
  [`../plans/vscode-workbench-behaviour.md`](../plans/vscode-workbench-behaviour.md),
  [`../requirements/global-toolbar.md`](../requirements/global-toolbar.md)
- Decisions: [`../decisions/0031-lsp-host-editor-and-agents.md`](../decisions/0031-lsp-host-editor-and-agents.md), <!-- req:editor-0030 -->
  [`../decisions/0007-hook-contribution-systems.md`](../decisions/0007-hook-contribution-systems.md),
  [`../decisions/0008-omnibar-contributions.md`](../decisions/0008-omnibar-contributions.md),
  [`../decisions/0026-global-toolbar-focused-target.md`](../decisions/0026-global-toolbar-focused-target.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)
