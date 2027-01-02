/**
 * Settings information architecture (UX §15): schema sections grouped
 * in the navigation by what the user came to do, not by which panel or
 * subsystem owns the keys. Order here is navigation order; a section
 * with no intent group yet lands in `More` so it stays reachable.
 */
export const INTENT_GROUPS: readonly { label: string; sections: readonly string[] }[] = [
  { label: 'Everyday', sections: ['general'] },
  { label: 'Look & layout', sections: ['layout', 'appearance'] },
  { label: 'Editing & files', sections: ['editor', 'workspace', 'document', 'diagram'] },
  { label: 'Tools', sections: ['terminal', 'browser', 'agent', 'database', 'plugins'] },
  { label: 'Media', sections: ['music', 'video'] },
  { label: 'Privacy & data', sections: ['keychain', 'clipboard'] },
  { label: 'Experimental', sections: ['labs'] },
];

export function settingsIntentGroup(sectionId: string): string {
  return INTENT_GROUPS.find((group) => group.sections.includes(sectionId))?.label ?? 'More';
}

/** Navigation rank of a section's intent group (lower opens first). */
export function settingsIntentRank(sectionId: string): number {
  const index = INTENT_GROUPS.findIndex((group) => group.sections.includes(sectionId));
  return index === -1 ? INTENT_GROUPS.length : index;
}

/** Navigation grouping choice (`general.settingsNavGrouping`): intent
 * groups by default; flat keeps schema order, alphabetical sorts by
 * section title — both under the Preferences heading. */
export type SettingsNavGrouping = 'intent' | 'flat' | 'alphabetical';

export function resolveSettingsNavGrouping(value: unknown): SettingsNavGrouping {
  return value === 'flat' || value === 'alphabetical' ? value : 'intent';
}

/** Navigation column width: the `--settings-nav-width` theme variable
 * is the one definition (registry default 10rem, adjustable in the
 * Theme editor and by profile-layer data). Dragging or arrow-keying
 * the column edge writes the same variable as a theme override in
 * both modes; double-clicking removes the override. */
export const SETTINGS_NAV_WIDTH_VAR = '--settings-nav-width';
export const SETTINGS_NAV_WIDTH_DEFAULT_REM = 10;
export const SETTINGS_NAV_WIDTH_MIN_REM = 8;
export const SETTINGS_NAV_WIDTH_MAX_REM = 20;

export function resolveSettingsNavWidthRem(value: unknown): number {
  const width =
    typeof value === 'number' && Number.isFinite(value) ? value : SETTINGS_NAV_WIDTH_DEFAULT_REM;
  const clamped = Math.min(SETTINGS_NAV_WIDTH_MAX_REM, Math.max(SETTINGS_NAV_WIDTH_MIN_REM, width));
  return Math.round(clamped * 1000) / 1000;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The `appearance.themeVars` record with the settings-nav width set
 * (rem) or removed (`null`, back to the registry default), in both
 * modes so the column keeps its width across light/dark. Every other
 * override and the preset ride through unchanged.
 */
export function withSettingsNavWidthOverride(
  themeVars: unknown,
  widthRem: number | null,
): Record<string, unknown> {
  const base = isRecord(themeVars) ? themeVars : {};
  const mode = (value: unknown): Record<string, unknown> => {
    const next = { ...(isRecord(value) ? value : {}) };
    if (widthRem === null) delete next[SETTINGS_NAV_WIDTH_VAR];
    else next[SETTINGS_NAV_WIDTH_VAR] = `${resolveSettingsNavWidthRem(widthRem)}rem`;
    return next;
  };
  return { ...base, dark: mode(base.dark), light: mode(base.light) };
}
