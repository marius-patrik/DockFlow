import { nodeBounds, type VectorDocument } from './model';
import type { AnchorRef } from './selection';
import { findNode } from './selection-find-node';
import type { SelectionHighlight } from './selection-transform';

/** Anchor filled/hollow states, handle lines and segment highlights. */
export function selectionHighlights(
  doc: VectorDocument,
  ids: string[],
  anchorSelection: AnchorRef[] = [],
): SelectionHighlight[] {
  const chosen = new Set(anchorSelection.map((r) => `${r.nodeId}:${r.subpath}:${r.anchor}`));
  return ids.flatMap((id) => {
    const node = findNode(doc, id);
    if (!node) return [];
    const anchors: SelectionHighlight['anchors'] = [];
    const segments: SelectionHighlight['segments'] = [];
    if (node.kind === 'path') {
      node.subpaths.forEach((sp, s) => {
        sp.anchors.forEach((a, i) => {
          anchors.push({
            point: a.point,
            selected: chosen.has(`${id}:${s}:${i}`),
            inHandle: a.inHandle,
            outHandle: a.outHandle,
          });
          const next = sp.anchors[i + 1] ?? (sp.closed ? sp.anchors[0] : undefined);
          if (next) segments.push({ a: a.point, b: next.point });
        });
      });
    }
    return [{ nodeId: id, bounds: nodeBounds(node), anchors, segments }];
  });
}
