/**
 * Setting defaults (key -> default value), derived from settings.yaml
 * at build time by .dev/scripts/generate-settings-defaults.ts into
 * settings-defaults.generated.ts. The full schema
 * (labels/descriptions/options) lives in settings-schema.ts and loads
 * with Settings/palette/edit-panel only; the shell needs defaults
 * synchronously at startup, so they ship as a literal.
 * Change a default in settings.yaml, never in the generated file.
 */
import type { SchemaSettingKey } from './settings-defaults.generated';

export * from './settings-defaults.generated';

/**
 * Persisted settings keys that are not user-facing schema fields:
 * profile/theme state, keybinding overrides and editor/workspace
 * state written by the shell itself. Declared once here so typed
 * accessors accept exactly the schema keys plus these — a new
 * internal key is added here, never read through an untyped string.
 */
export type InternalSettingKey =
  | 'appearance.customIcons'
  | 'appearance.fileIconMappings'
  | 'appearance.panelIconMappings'
  | 'appearance.profileState'
  | 'appearance.themeVars'
  | 'appearance.vscodeIconThemeDocuments'
  | 'editor.languageOverrides'
  | 'general.contextMenu'
  | 'general.declarativeLayout'
  | 'general.hiddenStatusItems'
  | 'general.panelSidebarWidths'
  | 'general.pinnedPanels'
  | 'general.shellLayout'
  | 'general.sidebarSectionState'
  | 'general.toolbarActionCustomisation'
  | 'git.blameEditorDecorationEnabled'
  | 'keybindings.overrides'
  | 'keybindings.whenClauses';

/** Every key a typed settings accessor may read. */
export type SettingKey = SchemaSettingKey | InternalSettingKey;
