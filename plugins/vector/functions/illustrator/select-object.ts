import type { VectorDocument } from './model';
import type { AnchorRef, ObjectCriterion } from './selection';
import { flattenNodes } from './selection-flatten-nodes';

export function selectObject(
  doc: VectorDocument,
  criterion: ObjectCriterion,
): { nodeIds: string[]; anchors: AnchorRef[] } {
  const nodeIds: string[] = [];
  const anchors: AnchorRef[] = [];
  for (const { node, selectable } of flattenNodes(doc)) {
    if (!selectable) continue;
    switch (criterion) {
      case 'all-text':
        if (node.kind === 'text') nodeIds.push(node.id);
        break;
      case 'point-text':
        if (node.kind === 'text' && (node.mode ?? 'point') === 'point') nodeIds.push(node.id);
        break;
      case 'area-text':
        if (node.kind === 'text' && node.mode === 'area') nodeIds.push(node.id);
        break;
      case 'brushes':
        if (node.appearance.items.some((i) => i.kind === 'stroke' && i.brushId))
          nodeIds.push(node.id);
        break;
      case 'clipping-masks':
        if (node.kind === 'group' && node.clip) nodeIds.push(node.id);
        break;
      case 'stray-points':
        if (node.kind === 'path' && node.subpaths.some((sp) => sp.anchors.length === 1))
          nodeIds.push(node.id);
        break;
      case 'direction-handles':
        if (node.kind === 'path') {
          node.subpaths.forEach((sp, s) => {
            sp.anchors.forEach((a, i) => {
              if (a.inHandle || a.outHandle)
                anchors.push({ nodeId: node.id, subpath: s, anchor: i });
            });
          });
          if (anchors.some((a) => a.nodeId === node.id)) nodeIds.push(node.id);
        }
        break;
    }
  }
  return { nodeIds, anchors };
}
