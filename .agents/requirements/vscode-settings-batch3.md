# VS Code parity — settings batch 3 (§28) <!-- req:vscode-settings-batch3-0001 -->

Preserved contract detail (former plan: vscode-settings-batch3.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-settings-batch3-0002 -->

Contract for six more §28 settings keys, as general settings usable by <!-- req:vscode-settings-batch3-0003 -->
every profile. No new dependencies, no profile special cases: the VS
Code profile ships VS Code's own defaults as layout-layer data.

<!-- req:vscode-settings-batch3-0004 -->

| Key | Type | Stock default | VS Code profile |
|---|---|---|---|
| `workbench.panel.alignment` | select `left`/`center`/`right`/`justify` | `justify` | `center` (VS Code default) | <!-- req:vscode-settings-batch3-0014 -->
| `workbench.preferredDarkColorTheme` | text | `''` (profile id) | account-level, not layer-set | <!-- req:vscode-settings-batch3-0015 -->
| `workbench.preferredLightColorTheme` | text | `''` (profile id) | account-level, not layer-set | <!-- req:vscode-settings-batch3-0016 -->
| `workbench.editor.editorActionsLocation` | select `default`/`titleBar`/`hidden` | `default` | `default` | <!-- req:vscode-settings-batch3-0017 -->
| `terminal.integrated.tabs.enabled` | boolean | `true` | `true` | <!-- req:vscode-settings-batch3-0018 -->
| `files.hotExit` | select `off`/`onExit`/`onExitAndWindowClose` | `onExit` | `onExit` | <!-- req:vscode-settings-batch3-0019 -->

Four are theme-managed workspace setting keys (schema field in <!-- req:vscode-settings-batch3-0005 -->
`settings.yaml`, default in `settings-defaults.ts`, listed in
`WORKSPACE_SETTING_KEYS` + `THEME_MANAGED_KEYS`). The preferred-theme
keys follow the panel-preferred contract instead: they name the
profile to activate, default `''`, and are account-level meta keys
outside every profile bucket — never layer-set, so neither
workspace-listed nor theme-managed. (Reconciled in the settings
contract drift fix; the earlier theme-name reading contradicted the
live App consumer.) Engines live in
`packages/client/src/lib/workbench-options/resolve-settings-batch3.ts`; junk resolves
to the stock default, never throws.

## Behaviour <!-- req:vscode-settings-batch3-0006 -->

- **Panel alignment**: applied as `data-panel-alignment` on `<html>`; <!-- req:vscode-settings-batch3-0007 -->
  CSS aligns the bottom panel edge group's tab strip
  (left/center/right; justify stretches tabs evenly).
- **Preferred colour themes**: when `window.autoDetectColorScheme` <!-- req:vscode-settings-batch3-0008 -->
  (or `appearance.theme: system`) resolves dark/light, the matching
  preferred theme name is published as `data-preferred-color-theme`
  on `<html>` and the resolved mode follows it — a preferred name
  containing "light" (case-insensitive) resolves light, "dark"
  resolves dark, otherwise the OS scheme decides. Empty/junk names
  fall back to the Default Dark/Light Modern names.
- **Editor actions location**: `data-editor-actions-location`; CSS <!-- req:vscode-settings-batch3-0009 -->
  `hidden` hides each group's right-actions container, `titleBar`
  hides it in groups too (actions remain reachable via palette /
  titlebar toolbar contributions), `default` is stock.
- **Terminal tabs**: `data-terminal-tabs="off"` hides the Terminal <!-- req:vscode-settings-batch3-0010 -->
  panel's tab in tab strips (panel stays openable via palette /
  pinned rail); `on` is stock.
- **Hot exit**: `data-hot-exit`; with `off`, closing/reloading the <!-- req:vscode-settings-batch3-0011 -->
  window while editor files are dirty triggers the browser's
  leave-confirmation (`beforeunload`); `onExit` /
  `onExitAndWindowClose` never prompt (dirty state is mirrored in
  the store and restored with the layout).

## Verification <!-- req:vscode-settings-batch3-0012 -->

Unit tests `.dev/tests/unit/vscode-settings-batch3.test.ts`: resolvers, <!-- req:vscode-settings-batch3-0013 -->
preferred-theme mode inference, hot-exit prompt predicate,
schema/defaults/theme-managed contract for all six keys. Biome
error-level clean on touched files, bun-build syntax on touched
components.
