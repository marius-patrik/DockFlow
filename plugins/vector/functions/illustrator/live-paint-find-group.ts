import type { VectorDocument } from './model';

export function findGroup(doc: VectorDocument, groupId: string) {
  const node = doc.nodes.find((n) => n.id === groupId);
  return node?.kind === 'group' ? node : null;
}
