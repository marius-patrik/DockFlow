import type { VectorDocument } from '../model';

export function renameColorGroup(
  doc: VectorDocument,
  groupId: string,
  name: string,
): VectorDocument {
  return {
    ...doc,
    colorGroups: (doc.colorGroups ?? []).map((g) =>
      g.id === groupId ? { ...g, name: name.trim() || g.name } : g,
    ),
  };
}
