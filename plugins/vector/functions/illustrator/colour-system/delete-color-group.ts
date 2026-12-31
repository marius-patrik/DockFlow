import type { VectorDocument } from '../model';

export function deleteColorGroup(doc: VectorDocument, groupId: string): VectorDocument {
  return { ...doc, colorGroups: (doc.colorGroups ?? []).filter((g) => g.id !== groupId) };
}
