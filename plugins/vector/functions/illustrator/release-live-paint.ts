import { findGroup } from './live-paint-find-group';
import { replaceNodes } from './live-paint-replace-nodes';
import type { VectorDocument } from './model';

/** Release a Live Paint group back to its source paths. */
export function releaseLivePaint(
  doc: VectorDocument,
  groupId: string,
): { document: VectorDocument; nodeIds: string[] } {
  const group = findGroup(doc, groupId);
  if (!group?.livePaint) return { document: doc, nodeIds: [] };
  return {
    document: replaceNodes(doc, [groupId], group.children),
    nodeIds: group.children.map((n) => n.id),
  };
}
