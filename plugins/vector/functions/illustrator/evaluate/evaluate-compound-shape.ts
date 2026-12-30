import type { Context, EvaluatedNode, GroupNodeT } from './evaluate-types';

/**
 * Compound shape (§6): the stored boolean rings render with the group
 * appearance; operands stay editable children and do not render.
 */
export function evaluateCompoundShape(node: GroupNodeT, ctx: Context): EvaluatedNode[] {
  const spec = node.compoundShape;
  if (!spec || spec.rings.length === 0) return [];
  return [
    {
      node: {
        kind: 'path',
        id: node.id,
        name: node.name,
        subpaths: spec.rings.map((ring) => ({
          closed: true,
          anchors: ring.map((point) => ({ point })),
        })),
        fillRule: 'evenodd',
        appearance: { ...node.appearance, opacity: ctx.opacity },
        visible: true,
        locked: node.locked,
      },
      clipPolygons: ctx.clipPolygons,
      maskShapes: ctx.maskShapes,
      maskInvert: ctx.maskInvert,
      maskClip: ctx.maskClip,
    },
  ];
}
