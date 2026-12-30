import { findGroup } from './live-paint-find-group';
import { replaceNodes } from './live-paint-replace-nodes';
import type { LivePaintSpec, VectorDocument } from './model';

export function updateLivePaint(
  doc: VectorDocument,
  groupId: string,
  update: (spec: LivePaintSpec) => LivePaintSpec,
): VectorDocument {
  const group = findGroup(doc, groupId);
  if (!group?.livePaint) return doc;
  return replaceNodes(doc, [groupId], [{ ...group, livePaint: update(group.livePaint) }]);
}
