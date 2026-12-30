import { fillItem, strokeItem, type VectorDocument, type VectorNode } from '../model';
import { evaluateNodes } from './evaluate-nodes';
import type { Context, EvaluatedNode, GroupNodeT } from './evaluate-types';

/**
 * Live Paint group (§3): painted faces render first, source paths
 * render stroke-only over them, painted edges render last.
 */
export function evaluateLivePaint(
  doc: VectorDocument,
  node: GroupNodeT,
  ctx: Context,
): EvaluatedNode[] {
  const spec = node.livePaint;
  if (!spec) return evaluateNodes(doc, node.children, ctx);
  const result: EvaluatedNode[] = [];
  for (const face of spec.faces) {
    if (!face.fill) continue;
    result.push({
      node: {
        kind: 'path',
        id: `${node.id}-${face.id}`,
        name: 'Live Paint face',
        subpaths: face.rings.map((ring) => ({
          closed: true,
          anchors: ring.map((point) => ({ point })),
        })),
        fillRule: 'evenodd',
        appearance: { items: [fillItem(face.fill)], opacity: ctx.opacity },
        visible: true,
        locked: false,
      },
      clipPolygons: ctx.clipPolygons,
      maskShapes: ctx.maskShapes,
      maskInvert: ctx.maskInvert,
      maskClip: ctx.maskClip,
    });
  }
  const strokeOnly = node.children.map((child) => ({
    ...child,
    appearance: {
      ...child.appearance,
      items: child.appearance.items.filter((item) => item.kind === 'stroke'),
    },
  })) as VectorNode[];
  result.push(...evaluateNodes(doc, strokeOnly, ctx));
  for (const edge of spec.edges) {
    if (!edge.stroke) continue;
    result.push({
      node: {
        kind: 'path',
        id: `${node.id}-${edge.id}`,
        name: 'Live Paint edge',
        subpaths: [{ closed: false, anchors: edge.points.map((point) => ({ point })) }],
        appearance: {
          items: [strokeItem(edge.stroke, edge.weight)],
          opacity: ctx.opacity,
        },
        visible: true,
        locked: false,
      },
      clipPolygons: ctx.clipPolygons,
      maskShapes: ctx.maskShapes,
      maskInvert: ctx.maskInvert,
      maskClip: ctx.maskClip,
    });
  }
  return result;
}
