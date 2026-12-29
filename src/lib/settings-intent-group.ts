/**
 * Settings information architecture (UX §15): schema sections grouped
 * in the navigation by what the user came to do, not by which panel or
 * subsystem owns the keys. Order here is navigation order; a section
 * with no intent group yet lands in `More` so it stays reachable.
 */
const INTENT_GROUPS: readonly { label: string; sections: readonly string[] }[] = [
  { label: 'Everyday', sections: ['general'] },
  { label: 'Look & layout', sections: ['layout', 'appearance'] },
  { label: 'Editing & files', sections: ['editor', 'workspace', 'document'] },
  { label: 'Tools', sections: ['terminal', 'browser', 'agent', 'database'] },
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
