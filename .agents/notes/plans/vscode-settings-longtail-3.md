# VS Code settings long tail 3 — contract

Slice 9 continuation. Four general theme-managed settings with real
consumers; stock defaults reproduce Dockflow, the VS Code profile ships
its values as layout-layer data. No profile special cases, no new
dependencies. (Associations/file-nesting/autofetch are on the unmerged
`agent/vscode-next` branch and deliberately untouched here.)

## Keys

- `files.encoding` (select, default `utf8`): default encoding the Code
  panel reads/writes with, from the existing server codec set
  (utf8/utf8bom/utf16le/utf16be/windows1250/windows1252/iso88591/
  iso88592). `utf8` keeps BOM/strict-UTF-8 detection; any other value
  is passed to `files.read` until the encoding picker overrides it.
  Junk resolves to `utf8`.
- `files.hotExit` (select `off`/`onExit`/`onExitAndWindowClose`,
  default `off`; VS Code profile ships `onExit`): dirty editor drafts
  persist to localStorage (capped 1 MB, per path) and restore on
  reopen when they differ from disk; cleared on save/clean. Both
  non-off modes restore (the window-close distinction has no separate
  surface in a web shell; stated in the setting description).
- `files.watcherExclude` (text globs, default empty; VS Code profile
  ships its `.git`/`node_modules` defaults): comma-separated globs in
  `files.exclude` syntax; watch broadcasts whose paths are all
  excluded no longer invalidate Explorer/git queries. A broadcast with
  no paths still invalidates (conservative).
- `git.blameEditorDecorationEnabled` (boolean, default `false`, the
  VS Code default): current-line blame annotation at end of line in
  the Code panel, from a new host-gated `git.blame` procedure
  (auto-MCP) running `git blame --porcelain` locally or on the SSH
  host; uncommitted lines read "Not committed yet", untracked files
  show nothing.

## Engines (pure, unit-tested)

- `packages/client/src/lib/workbench-options/resolve-files-encoding.ts`
- `packages/client/src/lib/workbench-options/hot-exit-draft.ts` (key/serialise/parse/
  restore decision, junk-tolerant)
- `packages/client/src/lib/workbench-options/watcher-exclude.ts` (broadcast filter
  over the shared glob matcher)
- `packages/client/src/lib/git-blame/parse-blame-porcelain.ts` +
  `format-blame-decoration.ts`

## Verification

Unit tests for every engine + settings/theme-managed contract;
Biome on touched files; bun-build syntax for EditorPanel/watch/server.
Full tsc/headless screenshot under parallel load is the standing caveat.
