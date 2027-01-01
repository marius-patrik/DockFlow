# VS Code workbench behaviour settings (slice 9 long tail 6) <!-- req:vscode-workbench-behaviour-0001 -->

Preserved contract detail (former plan: vscode-workbench-behaviour.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-workbench-behaviour-0002 -->

Contract for the next §28 settings batch. Every key is a general <!-- req:vscode-workbench-behaviour-0003 -->
Dockflow customisation: schema field in `settings.json` (stock default
= current behaviour unless noted), theme-managed so any profile ships
its value as layout-layer data, a real consumer, and unit-tested pure
resolvers. No profile branches, no new dependencies. Deliberately
disjoint from the unmerged `agent/vscode-next` (associations / file
nesting / autofetch) and `agent/vscode-next2` (encoding / hot exit /
watcher exclude / blame) branches.

## Keys in this batch <!-- req:vscode-workbench-behaviour-0004 -->

<!-- req:vscode-workbench-behaviour-0005 -->

| VS Code key | Dockflow key | Default (stock) | VS Code profile | Consumer |
| --- | --- | --- | --- | --- |
| `workbench.activityBar.compact` | `workbench.activityBarCompact` | `false` | — (same) | Vertical + horizontal activity bars shrink width/button/icon geometry by a fixed factor | <!-- req:vscode-workbench-behaviour-0019 -->
| `workbench.list.keyboardNavigation` | `workbench.listKeyboardNavigation` | `highlight` | — (same) | Explorer type-ahead: `simple` jumps to first name match, `highlight` jumps and marks the match, `filter` puts the typed text in the file search | <!-- req:vscode-workbench-behaviour-0020 -->
| `workbench.secondarySideBar.defaultVisibility` | `workbench.secondarySideBarDefaultVisibility` | `hidden` | — (same) | Changing the setting shows/hides the secondary sidebar; restored layout wins on load | <!-- req:vscode-workbench-behaviour-0021 -->
| `workbench.view.alwaysShowHeaderActions` | `workbench.viewAlwaysShowHeaderActions` | `false` | — (same) | Hover-revealed view actions (Open Editors close, Source Control row action, Clipboard row actions) stay visible | <!-- req:vscode-workbench-behaviour-0022 -->
| `chat.commandCenter.enabled` | `chat.commandCenterEnabled` | `true` | — (same) | Chat sparkle beside the command centre renders only when on | <!-- req:vscode-workbench-behaviour-0023 -->
| `window.customTitleBarVisibility` | `window.customTitleBarVisibility` | `auto` | — (same) | Title bar: `auto` stock, `never` hidden, `windowed` hidden while fullscreen; shell-layout edit mode always shows it | <!-- req:vscode-workbench-behaviour-0024 -->

## Semantics <!-- req:vscode-workbench-behaviour-0006 -->

- Activity bar compact composes with the `--activitybar-*` theme <!-- req:vscode-workbench-behaviour-0007 -->
  vars: compact multiplies the resolved width / button / icon sizes
  by 0.75 at the surface, so profile geometry (VS Code 48/48/24)
  compacts to 36/36/18 and Dockflow stock compacts proportionally.
  Labels, badges, drag reorder and context actions are unchanged.
- List keyboard navigation listens on the Explorer tree container: <!-- req:vscode-workbench-behaviour-0008 -->
  printable keys (no modifier, not typing in an input) accumulate a
  type-ahead buffer that resets after 800 ms. `simple` focuses the
  first visible row whose name starts with the buffer
  (diacritics-folded, case-insensitive); `highlight` does the same
  and stamps `data-keyboard-nav-match` on the row so the match is
  visibly marked until the buffer resets; `filter` writes the buffer
  into the Explorer search field instead (comfortable density; in
  compact density it falls back to highlight behaviour because there
  is no search field). Escape clears the buffer/match.
- Secondary sidebar default visibility is a default, not a lock: <!-- req:vscode-workbench-behaviour-0009 -->
  the restored layout's open state wins on load (first setting value
  is not applied); changing the setting afterwards shows or hides
  the secondary sidebar through the same edge-area toggle the
  keybinding uses, respecting `general.secondarySidebarEnabled`.
- Always-show header actions only changes opacity of the existing <!-- req:vscode-workbench-behaviour-0010 -->
  hover-revealed action clusters; focus visibility is unchanged.
- Chat command centre is ANDed with `window.commandCenter` and the <!-- req:vscode-workbench-behaviour-0011 -->
  element placement: it governs only the sparkle button.
- Custom title bar visibility is ANDed with hidden regions and zen <!-- req:vscode-workbench-behaviour-0012 -->
  mode; `never`/`windowed`-fullscreen hide the bar outside
  shell-layout edit mode (edit mode shows it so it stays editable,
  like hidden regions). Fullscreen is tracked from
  `document.fullscreenElement` + `fullscreenchange`.

## Pure engines <!-- req:vscode-workbench-behaviour-0013 -->

`packages/client/src/lib/workbench-options/` gains one-function-per-file resolvers: <!-- req:vscode-workbench-behaviour-0014 -->
`resolve-list-keyboard-navigation`,
`resolve-secondary-sidebar-default-visibility`,
`resolve-custom-title-bar-visibility`, and
`keyboard-nav-match` (buffer + candidate names → match index,
diacritics-folded). Junk/missing values resolve to the stock
defaults. Boolean keys consume `=== true` / `!== false` at the call
site like the existing workbench booleans.

## Persistence / migration <!-- req:vscode-workbench-behaviour-0015 -->

Settings persist localStorage + Postgres per account and per profile <!-- req:vscode-workbench-behaviour-0016 -->
like every theme-managed key; defaults reproduce stock behaviour
(list keyboard navigation is new for every profile, defaulting to
VS Code's `highlight`). `settings-defaults.ts` is regenerated from
`settings.json`; shell-layout `settingsKeys` declare the new keys on
the pinned-list / command-centre / layout-controls elements so
Configure… edits them inline.

## Status <!-- req:vscode-workbench-behaviour-0017 -->

- 2026-12-27: implemented. Parity 164 -> 170 checked / 481 open <!-- req:vscode-workbench-behaviour-0018 -->
  (6 §28 boxes flipped). Unit tests 6/6 new
  (`.dev/tests/unit/workbench-behaviour.test.ts`) + settings-defaults and
  workbench-chrome suites green. Remaining slice 9: long-tail keys
  (debug/extensions/telemetry/update/trust/remote/chat, panel
  alignment, preferred themes, terminal tabs, git parent folders,
  editor showTabs/actions location) plus merging
  `agent/vscode-next` / `agent/vscode-next2`. Remaining slices: 3
  (Codicon/Seti dependency pick), 10 remainder, 11.
