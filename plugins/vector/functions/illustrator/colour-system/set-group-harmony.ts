import type { HarmonyRule } from '../colour';
import type { VectorDocument } from '../model';
import { regenerateHarmonyGroup } from './regenerate-harmony-group';

export function setGroupHarmony(
  doc: VectorDocument,
  groupId: string,
  harmony: HarmonyRule | null,
): VectorDocument {
  const next = {
    ...doc,
    colorGroups: (doc.colorGroups ?? []).map((g) =>
      g.id === groupId ? { ...g, harmony: harmony ?? undefined } : g,
    ),
  };
  return harmony ? regenerateHarmonyGroup(next, groupId) : next;
}
