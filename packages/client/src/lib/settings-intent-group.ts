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

/** Navigation grouping choice (`general.settingsNavGrouping`): intent
 * groups by default; flat keeps schema order, alphabetical sorts by
 * section title — both under the surface heading. */
export type SettingsNavGrouping = 'intent' | 'flat' | 'alphabetical';

export function settingsIntentGroup(sectionId: string): string {
  return INTENT_GROUPS.find((group) => group.sections.includes(sectionId))?.label ?? 'More';
}
