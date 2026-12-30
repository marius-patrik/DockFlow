import { computeEdges } from './compute-edges';
import { computeFaces } from './compute-faces';
import { replaceNodes } from './live-paint-replace-nodes';
import {
  defaultAppearance,
  type LivePaintFace,
  type LivePaintGapSize,
  newId,
  type VectorDocument,
  type VectorNode,
} from './model';
import type { ClipperLike } from './pathfinder';
import { proxyPaint } from './proxy-paint';
import { resolveGap } from './resolve-gap';

/** Make a Live Paint group from the selected artwork (parity §3). */
export function makeLivePaint(
  c: ClipperLike,
  doc: VectorDocument,
  ids: string[],
  options: { gapSize?: LivePaintGapSize | undefined; gap?: number | undefined } = {},
): { document: VectorDocument; groupId: string | null } {
  const nodes = doc.nodes.filter((n) => ids.includes(n.id) && !n.locked);
  if (!nodes.length) return { document: doc, groupId: null };
  const gapSize = options.gapSize ?? 'small';
  const gap = resolveGap(gapSize, options.gap);
  const faces: LivePaintFace[] = computeFaces(c, nodes, gap).map((face) => {
    const fill = proxyPaint(nodes[face.operand]?.appearance ?? defaultAppearance(), 'fill');
    return {
      id: newId('face'),
      rings: face.rings,
      fill: fill.type === 'none' ? null : structuredClone(fill),
    };
  });
  const group: VectorNode = {
    kind: 'group',
    id: newId('live-paint'),
    name: 'Live Paint Group',
    children: nodes,
    livePaint: { gapSize, gap, faces, edges: computeEdges(nodes, gap) },
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
    layerId: nodes[0]?.layerId,
  };
  return { document: replaceNodes(doc, ids, [group]), groupId: group.id };
}
