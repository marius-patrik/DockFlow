# VS Code workbench chrome settings (slice 9 long tail 7) <!-- req:vscode-workbench-chrome-2-0001 -->

Preserved contract detail (former plan: vscode-workbench-chrome-2.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-workbench-chrome-2-0002 -->

Contract for the next §28 settings batch. Every key is a general <!-- req:vscode-workbench-chrome-2-0003 -->
Dockflow customisation: schema field in `settings.json` (stock default
= current behaviour), theme-managed so any profile ships its value as
layout-layer data, a real consumer, and unit-tested pure resolvers.
No profile branches, no new dependencies. Deliberately disjoint from
the unmerged `agent/vscode-next` (associations / file nesting /
autofetch) and `agent/vscode-next2` (encoding / hot exit / watcher
exclude / blame) branches.

## Keys in this batch <!-- req:vscode-workbench-chrome-2-0004 -->

<!-- req:vscode-workbench-chrome-2-0005 -->

| VS Code key | Dockflow key | Default (stock) | Consumer |
| --- | --- | --- | --- |
| `window.titleBarStyle` | `window.titleBarStyle` | `custom` | `native` hides the custom title bar (the OS/Tauri frame owns it); shell-layout edit mode still shows it | <!-- req:vscode-workbench-chrome-2-0018 -->
| `workbench.editor.showTabs` | `workbench.editorShowTabs` | `multiple` | `single` shows only the active tab in each group; `none` hides the tab strip (group header actions stay reachable via palette/menus) | <!-- req:vscode-workbench-chrome-2-0019 -->
| `workbench.editor.editorActionsLocation` | `workbench.editorActionsLocation` | `default` | `titleBar` keeps panel actions only in the global toolbar (no per-panel fallback); `hidden` hides editor actions in both surfaces | <!-- req:vscode-workbench-chrome-2-0020 -->
| `workbench.productIconTheme` | `workbench.productIconTheme` | `default` | `animated` / `static` product (UI) icon pack, overriding `appearance.uiIconPack`; `default` follows it | <!-- req:vscode-workbench-chrome-2-0021 -->
| `workbench.welcomePage.walkthroughs.openOnInstall` | `workbench.walkthroughsOpenOnInstall` | `true` | Off: the empty workspace skips the onboarding profile picker + setup checklist | <!-- req:vscode-workbench-chrome-2-0022 -->

## Semantics <!-- req:vscode-workbench-chrome-2-0006 -->

- Title bar style composes with hidden regions and <!-- req:vscode-workbench-chrome-2-0007 -->
  `window.customTitleBarVisibility`: any of them hiding the bar wins;
  edit mode always shows it so it stays configurable. In the web
  shell `native` simply removes the custom bar (there is no OS frame
  to defer to); the Tauri shell gets the native frame.
- Show tabs is stamped on `<html data-show-tabs>` by <!-- req:vscode-workbench-chrome-2-0008 -->
  `applySettings` (like tab sizing / wrap tabs); index.css owns the
  geometry. `single` hides inactive tabs in every group (pinned tabs
  stay visible — they are the compact always-visible area in VS Code
  too). `none` collapses the tab strip container to zero height;
  the empty-main-group tab bar still exists in the layout model, it
  is only not painted, and switching back to `multiple` restores it.
- Editor actions location composes with `general.panelToolbar`: <!-- req:vscode-workbench-chrome-2-0009 -->
  `default` is stock (global toolbar, per-panel fallback per
  panelToolbar). `titleBar` suppresses the per-panel fallback even
  when the global toolbar is not visible or panelToolbar is
  `always` — actions live in the title bar only, as in VS Code.
  `hidden` additionally suppresses the global toolbar's action row.
  Menus (File/Edit/View) are not editor actions and stay reachable
  through the menubar / panel menu buttons where they already are;
  when the fallback is suppressed and the menubar is hidden, the
  palette and context menus still reach every command.
- Product icon theme: Dockflow's UI icon pack is the product icon <!-- req:vscode-workbench-chrome-2-0010 -->
  theme (file icons are the separate `appearance.fileIconPack`).
  `default` follows `appearance.uiIconPack`; `animated`/`static`
  win over it, so a profile can pin product icons without touching
  the user's pack choice for other profiles (settings are per
  profile already; the override is for layer data).
- Walkthroughs open on install governs only the first-run empty <!-- req:vscode-workbench-chrome-2-0011 -->
  workspace surface (onboarding profile picker + setup checklist).
  Returning users with recents/pins already get the launchpad; with
  the setting off, a fresh workspace gets the watermark hints only.

## Pure engines <!-- req:vscode-workbench-chrome-2-0012 -->

`packages/client/src/lib/workbench-options/` gains one-function-per-file resolvers: <!-- req:vscode-workbench-chrome-2-0013 -->
`resolve-title-bar-style`, `resolve-editor-show-tabs`,
`resolve-editor-actions-location`, `resolve-product-icon-theme`
(product theme + ui pack → effective pack). Junk/missing values
resolve to the stock defaults. The walkthroughs boolean consumes
`!== false` at the call site like the existing workbench booleans.

## Persistence / migration <!-- req:vscode-workbench-chrome-2-0014 -->

Settings persist localStorage + Postgres per account and per profile <!-- req:vscode-workbench-chrome-2-0015 -->
like every theme-managed key; defaults reproduce stock behaviour.
`settings-defaults.ts` is regenerated from `settings.json`;
shell-layout `settingsKeys` declare the new keys on the
toolbar-actions / layout-controls elements so Configure… edits them
inline.

## Status <!-- req:vscode-workbench-chrome-2-0016 -->

- 2026-12-27: implemented. Parity 170 -> 175 checked / 476 open <!-- req:vscode-workbench-chrome-2-0017 -->
  (5 §28 boxes flipped). Unit tests 6/6 new
  (`.dev/tests/unit/workbench-chrome-2.test.ts`) + settings-defaults and
  workbench-chrome/behaviour suites green. Remaining slice 9 after this batch: panel
  alignment, preferred dark/light themes, terminal tabs, git parent
  folders, debug/extensions/telemetry/update/trust/remote/inline-chat
  keys (need their subsystems), plus merging `agent/vscode-next` /
  `agent/vscode-next2`. Remaining slices: 3 (Codicon/Seti dependency
  pick), 10 remainder, 11.
