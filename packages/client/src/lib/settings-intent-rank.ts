import { INTENT_GROUPS } from './settings-intent-group';

/** Navigation rank of a section's intent group (lower opens first). */
export function settingsIntentRank(sectionId: string): number {
  const index = INTENT_GROUPS.findIndex((group) => group.sections.includes(sectionId));
  return index === -1 ? INTENT_GROUPS.length : index;
}
