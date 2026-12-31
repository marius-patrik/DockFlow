import { resolveColourVisionPreset } from '@/lib/accessibility/resolve-colour-vision-preset';
import { migratePinnedPanels } from '@/lib/migrate-pinned-panels';
import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { migrateLegacyProfileSettings } from '@/lib/theme-stack';
import { defaultValues } from './default-values';
import {
  HIGHLIGHT_STYLES,
  type HighlightStyle,
  LEGACY_TAB_HIGHLIGHT,
  type SettingsValues,
} from './settings-values';

/** Keep only known keys, filling missing ones from schema defaults. */
export function mergeWithDefaults(rawValues: SettingsValues | null | undefined): SettingsValues {
  const values = rawValues ? migrateSettingKeys(rawValues) : rawValues;
  const merged = defaultValues();
  if (values) {
    for (const key of Object.keys(SETTING_DEFAULTS)) {
      if (key in values) merged[key] = values[key];
    }
    // Non-schema extras that ride along in the same record (account-synced):
    // pinned panels + keybinding overrides.
    if (Array.isArray(values['general.pinnedPanels'])) {
      // Document + Code merge: legacy 'editor' pin becomes 'document'.
      merged['general.pinnedPanels'] = migratePinnedPanels(values['general.pinnedPanels']);
    }
    merged['general.pinnedPanelsDocumentMigrated'] = true;
    // Colour-vision palette was a boolean before the blue-yellow
    // preset: stored true/false migrate to the preset they meant, so
    // the select form and validation see a current value and storage
    // self-heals on the next save.
    if ('appearance.colourVisionSafe' in values) {
      merged['appearance.colourVisionSafe'] = resolveColourVisionPreset(
        values['appearance.colourVisionSafe'],
      );
    }
    if (values['keybindings.overrides'] && typeof values['keybindings.overrides'] === 'object') {
      merged['keybindings.overrides'] = values['keybindings.overrides'];
    }
    if (
      values['keybindings.whenClauses'] &&
      typeof values['keybindings.whenClauses'] === 'object'
    ) {
      merged['keybindings.whenClauses'] = values['keybindings.whenClauses'];
    }
    if (values['appearance.themeVars'] && typeof values['appearance.themeVars'] === 'object') {
      merged['appearance.themeVars'] = values['appearance.themeVars'];
    }
    // Theme stack/profile state + icon mappings ride along (see theme-stack.ts).
    for (const extra of [
      'appearance.profileState',
      'appearance.panelIconMappings',
      'appearance.fileIconMappings',
      'appearance.customIcons',
      'general.contextMenu',
      // Status-bar item visibility toggles + per-file language modes
      // (VS Code slice 6 pickers; written by the status bar itself).
      'general.hiddenStatusItems',
      'editor.languageOverrides',
      // Sidebar section expansion/scroll memory per workspace
      // (written by SidebarSection itself).
      'general.sidebarSectionState',
      // Global-toolbar action order/visibility (written by the
      // toolbar's own Customise menu).
      'general.toolbarActionCustomisation',
      // Declarative layout document (layout.json tree, written by
      // the layout editor's declarative section).
      'general.declarativeLayout',
      // VS Code settings keys preserved verbatim from import for
      // lossless re-export (unknown/extension/language blocks).
      'general.vscodeSettingsPreserved',
      // VS Code file/product icon theme documents preserved verbatim
      // from import for lossless re-export (unknown keys, font
      // glyphs, variants — vscode-format-extended.md §1–§2).
      'appearance.vscodeIconThemeDocuments',
    ]) {
      if (extra in values) merged[extra] = values[extra];
    }
    // Shell layout config (null = not edited yet, seed from locations).
    if ('general.shellLayout' in values) {
      merged['general.shellLayout'] = values['general.shellLayout'];
    }
    // Tab style + highlight style ride along even before/without a
    // settings.yaml field, so a stored value is never dropped by the
    // schema merge. Migration: legacy tabStyle 'bottom-line'/'top-line'
    // (shape + active line in one value) becomes shape 'flat' — the flat
    // full-height geometry those styles always had — plus the matching
    // highlightStyle, unless a valid highlightStyle is already stored
    // (that explicit choice wins; the shape still migrates to 'flat').
    // The migrated record is what gets persisted on the next save, so
    // storage self-heals; old values keep parsing here indefinitely.
    const rawTabStyle = values['appearance.tabStyle'];
    const rawHighlightStyle = values['appearance.highlightStyle'];
    const legacyHighlight =
      typeof rawTabStyle === 'string' ? LEGACY_TAB_HIGHLIGHT[rawTabStyle] : undefined;
    if (legacyHighlight) {
      merged['appearance.tabStyle'] = 'flat';
    } else if (typeof rawTabStyle === 'string') {
      merged['appearance.tabStyle'] = rawTabStyle;
    }
    if (HIGHLIGHT_STYLES.includes(rawHighlightStyle as HighlightStyle)) {
      merged['appearance.highlightStyle'] = rawHighlightStyle;
    } else if (legacyHighlight) {
      merged['appearance.highlightStyle'] = legacyHighlight;
    }
    // An invalid stored highlightStyle falls back to the schema default
    // ('fill') instead of propagating into the form/validation.
  }
  // Settings are per profile: a legacy global record seeds the active
  // profile's snapshot from its current values (.agents/notes/plans/
  // settings-per-profile.md). Every load path passes through here.
  return migrateLegacyProfileSettings(merged);
}
