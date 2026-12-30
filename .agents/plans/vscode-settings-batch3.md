# VS Code parity — settings batch 3 (§28)

Contract for six more §28 settings keys, as general settings usable by
every profile. No new dependencies, no profile special cases: the VS
Code profile ships VS Code's own defaults as layout-layer data.

| Key | Type | Stock default | VS Code profile |
|---|---|---|---|
| `workbench.panel.alignment` | select `left`/`center`/`right`/`justify` | `justify` | `center` (VS Code default) |
| `workbench.preferredDarkColorTheme` | text | `''` (profile id) | account-level, not layer-set |
| `workbench.preferredLightColorTheme` | text | `''` (profile id) | account-level, not layer-set |
| `workbench.editor.editorActionsLocation` | select `default`/`titleBar`/`hidden` | `default` | `default` |
| `terminal.integrated.tabs.enabled` | boolean | `true` | `true` |
| `files.hotExit` | select `off`/`onExit`/`onExitAndWindowClose` | `onExit` | `onExit` |

Four are theme-managed workspace setting keys (schema field in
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

## Behaviour

- **Panel alignment**: applied as `data-panel-alignment` on `<html>`;
  CSS aligns the bottom panel edge group's tab strip
  (left/center/right; justify stretches tabs evenly).
- **Preferred colour themes**: when `window.autoDetectColorScheme`
  (or `appearance.theme: system`) resolves dark/light, the matching
  preferred theme name is published as `data-preferred-color-theme`
  on `<html>` and the resolved mode follows it — a preferred name
  containing "light" (case-insensitive) resolves light, "dark"
  resolves dark, otherwise the OS scheme decides. Empty/junk names
  fall back to the Default Dark/Light Modern names.
- **Editor actions location**: `data-editor-actions-location`; CSS
  `hidden` hides each group's right-actions container, `titleBar`
  hides it in groups too (actions remain reachable via palette /
  titlebar toolbar contributions), `default` is stock.
- **Terminal tabs**: `data-terminal-tabs="off"` hides the Terminal
  panel's tab in tab strips (panel stays openable via palette /
  pinned rail); `on` is stock.
- **Hot exit**: `data-hot-exit`; with `off`, closing/reloading the
  window while editor files are dirty triggers the browser's
  leave-confirmation (`beforeunload`); `onExit` /
  `onExitAndWindowClose` never prompt (dirty state is mirrored in
  the store and restored with the layout).

## Verification

Unit tests `.dev/tests/unit/vscode-settings-batch3.test.ts`: resolvers,
preferred-theme mode inference, hot-exit prompt predicate,
schema/defaults/theme-managed contract for all six keys. Biome
error-level clean on touched files, bun-build syntax on touched
components.
