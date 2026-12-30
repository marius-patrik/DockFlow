import { resolveColourVisionPreset } from '@/lib/accessibility/resolve-colour-vision-preset';
import { accountMirrorKey, currentAccountId } from '@/lib/account-epoch';
import type { SettingDanger } from '@/lib/dangerous-setting/setting-danger';
import { migratePinnedPanels } from '@/lib/migrate-pinned-panels';
import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { SYNCED_SETTING_KEYS } from '@/lib/profile-sync/synced-setting-keys';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { migrateLegacyProfileSettings } from '@/lib/theme-stack';

/** Settings schema types, defaults/merge and localStorage
 * persistence (see settings.ts for live application). */

export type SettingFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'slider'
  | 'color'
  | 'font'
  | 'wallpaper'
  | 'date'
  | 'password';

export interface SettingOption {
  value: string;
  label: string;
}

export interface SettingField {
  key: string;
  label: string;
  description?: string | undefined;
  type: SettingFieldType;
  default: unknown;
  options?: SettingOption[] | undefined;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  /** Display/input unit for numeric fields (px, ms, %, …); UX phase 32. */
  unit?: string;
  placeholder?: string;
  required?: boolean;
  danger?: SettingDanger | undefined;
  /** Per-feature feedback link (Labs flags, §22); rendered under the description. */
  feedbackUrl?: string | undefined;
}

export interface SettingSection {
  id: string;
  title: string;
  description?: string | undefined;
  fields: SettingField[];
}

export type SettingsValues = Record<string, unknown>;

/**
 * Tab SHAPE only (appearance.tabStyle); CSS in index.css [data-tab-style].
 * The old 'bottom-line'/'top-line' values conflated shape with the active
 * indication — they now parse as shape 'flat' + the matching
 * highlightStyle (see mergeWithDefaults migration).
 */
export type TabStyle = 'molded' | 'filled' | 'pill' | 'flat';

/**
 * Active/selected indication everywhere (appearance.highlightStyle); CSS
 * in index.css [data-highlight-style]. Default 'fill': a tinted fill in
 * the highlight colour, matching the filled look of the default pill
 * tabs without the old hard side bar on sidebar items.
 */
export type HighlightStyle =
  'fill' | 'bottom-line' | 'top-line' | 'side-line' | 'border' | 'dot' | 'glow';

export const TAB_STYLES: readonly TabStyle[] = ['molded', 'filled', 'pill', 'flat'];
export const HIGHLIGHT_STYLES: readonly HighlightStyle[] = [
  'fill',
  'bottom-line',
  'top-line',
  'side-line',
  'border',
  'dot',
  'glow',
];
/** Legacy tabStyle values that were really highlight styles. */
export const LEGACY_TAB_HIGHLIGHT: Record<string, HighlightStyle> = {
  'bottom-line': 'bottom-line',
  'top-line': 'top-line',
};

export function defaultValues(): SettingsValues {
  return { ...SETTING_DEFAULTS };
}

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
      // Per-account synced panel state (KiCad setups/policy/3D
      // presentation, Illustrator workspace, Blender layout/workspace).
      ...SYNCED_SETTING_KEYS,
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

// --- localStorage persistence ------------------------------------------------

const LOCAL_KEY = 'dockflow-settings';

export interface StoredSettings {
  values: SettingsValues;
  updatedAt: string | null;
}

/**
 * The local mirror belongs to one account
 * (`dockflow-settings:<userId|anonymous>`, .agents/notes/requirements/async-ownership.md):
 * switching account swaps to that account's copy, so one account's
 * settings never render for — or sync into — the next. The legacy
 * unkeyed copy migrates once: the first signed-in account claims it.
 */
export function loadLocalSettings(userId: string | null = currentAccountId()): StoredSettings {
  try {
    const key = accountMirrorKey(LOCAL_KEY, userId);
    let raw = localStorage.getItem(key);
    if (!raw && userId) {
      const legacy = localStorage.getItem(LOCAL_KEY);
      if (legacy) {
        localStorage.setItem(key, legacy);
        localStorage.removeItem(LOCAL_KEY);
        raw = legacy;
      }
    }
    if (!raw && !userId) raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return { values: defaultValues(), updatedAt: null };
    const parsed = JSON.parse(raw) as Partial<StoredSettings>;
    return {
      values: mergeWithDefaults(parsed.values),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return { values: defaultValues(), updatedAt: null };
  }
}

export function saveLocalSettings(
  values: SettingsValues,
  updatedAt: string,
  userId: string | null = currentAccountId(),
): void {
  try {
    localStorage.setItem(
      accountMirrorKey(LOCAL_KEY, userId),
      JSON.stringify({ values, updatedAt }),
    );
    // An account-owned write retires the legacy unkeyed copy so a later
    // account can never claim stale values.
    if (userId) localStorage.removeItem(LOCAL_KEY);
  } catch {
    // Storage full/blocked: server copy (when signed in) still persists.
  }
}
