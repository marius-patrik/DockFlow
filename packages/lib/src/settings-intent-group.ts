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

/** Navigation column width (`general.settingsNavWidth`, px): the
 * Settings nav is resizable by drag/keyboard and the width persists
 * as a setting, clamped to the schema range. */
export const SETTINGS_NAV_WIDTH_DEFAULT = 176;
export const SETTINGS_NAV_WIDTH_MIN = 140;
export const SETTINGS_NAV_WIDTH_MAX = 320;

export function resolveSettingsNavWidth(value: unknown): number {
  const width =
    typeof value === 'number' && Number.isFinite(value) ? value : SETTINGS_NAV_WIDTH_DEFAULT;
  return Math.min(SETTINGS_NAV_WIDTH_MAX, Math.max(SETTINGS_NAV_WIDTH_MIN, Math.round(width)));
}
