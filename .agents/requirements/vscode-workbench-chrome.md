# VS Code workbench chrome & tree settings (slice 9 long tail 5) <!-- req:vscode-workbench-chrome-0001 -->

Preserved contract detail (former plan: vscode-workbench-chrome.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-workbench-chrome-0002 -->

Contract for the next §28 settings batch. Every key is a general <!-- req:vscode-workbench-chrome-0003 -->
Dockflow customisation: schema field in `settings.json` (stock default
= current behaviour), theme-managed so any profile ships its value as
layout-layer data, a real consumer, and unit-tested pure resolvers.
No profile branches, no new dependencies. Deliberately disjoint from
the unmerged `agent/vscode-next` (associations / file nesting /
autofetch) and `agent/vscode-next2` (encoding / hot exit / watcher
exclude / blame) branches.

## Keys in this batch <!-- req:vscode-workbench-chrome-0004 -->

<!-- req:vscode-workbench-chrome-0005 -->

| VS Code key | Dockflow key | Default (stock) | VS Code profile | Consumer |
| --- | --- | --- | --- | --- |
| `window.menuBarVisibility` | `window.menuBarVisibility` | `classic` | — (same) | Menubar shell element: classic row / compact single menu / toggle (Alt shows/hides) / hidden | <!-- req:vscode-workbench-chrome-0018 -->
| `window.commandCenter` | `window.commandCenter` | `true` | — (same) | Command-centre shell element renders only when on (placement stays shell-layout data) | <!-- req:vscode-workbench-chrome-0019 -->
| `workbench.statusBar.visible` | `workbench.statusBarVisible` | `true` | — (same) | Status bar footer renders only when on; shell-layout edit mode still shows it | <!-- req:vscode-workbench-chrome-0020 -->
| `workbench.tree.expandMode` | `workbench.treeExpandMode` | `singleClick` | — (same) | Explorer folders: single click toggles, or double click toggles (twistie always single-click) | <!-- req:vscode-workbench-chrome-0021 -->
| `workbench.list.horizontalScrolling` | `workbench.listHorizontalScrolling` | `false` | — (same) | Explorer list scrolls horizontally with untruncated names instead of truncating | <!-- req:vscode-workbench-chrome-0022 -->
| `explorer.incrementalNaming` | `explorer.incrementalNaming` | `smart` | `simple` | New file/folder prefill: smart sibling inference (stock), simple `untitled`/`new-folder` uniquified, disabled = empty | <!-- req:vscode-workbench-chrome-0023 -->

## Semantics <!-- req:vscode-workbench-chrome-0006 -->

- Menu bar visibility composes with shell layout: the setting governs <!-- req:vscode-workbench-chrome-0007 -->
  the placed `menubar` element wherever it lives; removing the element
  or hiding its region still wins. `hidden` renders nothing outside
  shell-layout edit mode (edit mode shows the classic row so the
  element stays findable/configurable, like hidden regions).
  `toggle` starts hidden; pressing Alt (keydown, no repeat, no other
  modifier chord consumed) flips visibility, matching VS Code.
  `compact` collapses File/Edit/View/panel/Window/Help into one
  hamburger menu whose submenus carry the same items.
- Command centre and status bar visibility are master switches over <!-- req:vscode-workbench-chrome-0008 -->
  their placed element/region, ANDed with the existing hidden-region
  and element-placement data — never a replacement for it.
- Tree expand mode: in `doubleClick`, a folder row click only focuses <!-- req:vscode-workbench-chrome-0009 -->
  the entry, double click toggles, and the twistie (chevron) toggles
  on single click. Auto-reveal expansion is unaffected.
- Horizontal scrolling: the Explorer scroll viewport gains horizontal <!-- req:vscode-workbench-chrome-0010 -->
  overflow and rows size to content (`min-w-max`, no truncation);
  off keeps today's truncating rows exactly.
- Incremental naming only changes the create-dialog prefill: <!-- req:vscode-workbench-chrome-0011 -->
  `smart` is the existing sibling/active-file inference, `simple`
  pre-fills `untitled` (file) / `new-folder` (folder) uniquified
  against siblings with no extension inference, `disabled` pre-fills
  nothing. The late sibling fetch never replaces user typing in any
  mode.

## Pure engines <!-- req:vscode-workbench-chrome-0012 -->

`packages/client/src/lib/workbench-options/` gains one-function-per-file resolvers: <!-- req:vscode-workbench-chrome-0013 -->
`resolve-menu-bar-visibility`, `resolve-tree-expand-mode`,
`resolve-incremental-naming`, and `incremental-name` (simple-mode
prefill + uniquify). Junk/missing values resolve to the stock
defaults. Boolean keys consume `!== false` / `=== true` at the call
site like the existing workbench booleans.

## Persistence / migration <!-- req:vscode-workbench-chrome-0014 -->

Settings persist localStorage + Postgres per account and per profile <!-- req:vscode-workbench-chrome-0015 -->
like every theme-managed key; defaults reproduce stock behaviour, so
existing accounts see no change. The VS Code profile ships
`explorer.incrementalNaming: "simple"` as layout data (its only
divergence in this batch). `settings-defaults.ts` is regenerated from
`settings.json`; shell-layout `settingsKeys` declare the new keys on
the menubar / command-centre / layout-controls elements so
Configure… edits them inline.

## Status <!-- req:vscode-workbench-chrome-0016 -->

- 2026-12-27: implemented. Parity 158 -> 164 checked / 487 open <!-- req:vscode-workbench-chrome-0017 -->
  (6 §28 boxes flipped). Unit tests 7/7 new
  (`.dev/tests/unit/workbench-chrome.test.ts`) + settings-defaults parity.
  Remaining slice 9: long-tail keys (debug/extensions/telemetry/
  update/trust/remote/chat, activity-bar compact, panel alignment,
  preferred themes, terminal tabs, git parent folders) plus merging
  `agent/vscode-next` / `agent/vscode-next2`. Remaining slices: 3
  (Codicon/Seti dependency pick), 10 remainder, 11.
