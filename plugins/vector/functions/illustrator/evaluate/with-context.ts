import { expandStrokeItem } from '../brushes';
import type { Appearance, VectorDocument, VectorNode } from '../model';
import { applyEffects } from './apply-effects';
import type { Context, EvaluatedNode } from './evaluate-types';

export function withContext(
  doc: VectorDocument,
  node: Exclude<VectorNode, { kind: 'group' } | { kind: 'symbol' }>,
  ctx: Context,
): EvaluatedNode[] {
  const effected = applyEffects(doc, node, ctx);
  if (effected) return effected;
  // Brush/width strokes expand to filled paths in stack order.
  const expanded: EvaluatedNode[] = [];
  const plainItems = node.appearance.items.filter((item) => {
    if (!item.visible) return false;
    const brushNodes = expandStrokeItem(doc, node, item);
    if (brushNodes) {
      for (const brushNode of brushNodes) {
        if (brushNode.kind === 'group' || brushNode.kind === 'symbol') continue;
        expanded.push({
          node: {
            ...brushNode,
            appearance: {
              ...brushNode.appearance,
              opacity: brushNode.appearance.opacity * node.appearance.opacity * ctx.opacity,
            },
          },
          clipPolygons: ctx.clipPolygons,
          maskShapes: ctx.maskShapes,
          maskInvert: ctx.maskInvert,
          maskClip: ctx.maskClip,
        });
      }
      return false;
    }
    return true;
  });
  const appearance: Appearance = {
    ...node.appearance,
    opacity: node.appearance.opacity * ctx.opacity,
    items: plainItems.map((item) =>
      node.appearance.blendMode && item.blendMode === 'normal'
        ? { ...item, blendMode: node.appearance.blendMode }
        : item,
    ),
  };
  const self: EvaluatedNode[] =
    plainItems.length > 0
      ? [
          {
            node: { ...node, appearance },
            clipPolygons: ctx.clipPolygons,
            maskShapes: ctx.maskShapes,
            maskInvert: ctx.maskInvert,
            maskClip: ctx.maskClip,
          },
        ]
      : [];
  // Items are stored top-first; expanded strokes keep their stack place
  // approximately by painting before the remaining plain items when the
  // brush stroke was the top item, after otherwise.
  const brushWasTop = node.appearance.items[0]?.brushId !== undefined;
  return brushWasTop ? [...self, ...expanded] : [...expanded, ...self];
}
