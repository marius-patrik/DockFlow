import type { HarmonyRule } from '../colour';
import { harmonyColors } from '../harmony-colors';
import type { Swatch, VectorDocument } from '../model';

/** Harmony-linked group: members regenerate from the base (first member). */
export function regenerateHarmonyGroup(doc: VectorDocument, groupId: string): VectorDocument {
  const group = (doc.colorGroups ?? []).find((g) => g.id === groupId);
  if (!group?.harmony) return doc;
  const members = group.swatchIds
    .map((id) => doc.swatches.find((s) => s.id === id))
    .filter((s): s is Swatch => Boolean(s));
  if (members.length < 2) return doc;
  const colors = harmonyColors(members[0]?.color ?? '#000000', group.harmony as HarmonyRule);
  const recolor = new Map(members.slice(1).map((s, i) => [s.id, colors[(i + 1) % colors.length]]));
  return {
    ...doc,
    swatches: doc.swatches.map((s) =>
      recolor.has(s.id) ? { ...s, color: recolor.get(s.id) as string } : s,
    ),
  };
}
