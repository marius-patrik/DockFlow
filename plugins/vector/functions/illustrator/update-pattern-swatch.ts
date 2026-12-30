import type { Paint, PatternPaint, VectorDocument, VectorNode } from './model';

/** Editing a pattern swatch propagates to every referencing paint. */
export function updatePatternSwatch(
  doc: VectorDocument,
  swatchId: string,
  paint: PatternPaint,
): VectorDocument {
  const next = { ...paint, swatchId };
  const mapPaint = (p: Paint): Paint =>
    p.type === 'pattern' && p.swatchId === swatchId
      ? { ...next, offsetX: p.offsetX, offsetY: p.offsetY, rotation: p.rotation }
      : p;
  const mapNode = (node: VectorNode): VectorNode => {
    const mapped = {
      ...node,
      appearance: {
        ...node.appearance,
        items: node.appearance.items.map((i) => ({ ...i, paint: mapPaint(i.paint) })),
      },
    };
    if (mapped.kind === 'group') mapped.children = mapped.children.map(mapNode);
    return mapped;
  };
  return {
    ...doc,
    nodes: doc.nodes.map(mapNode),
    swatches: doc.swatches.map((s) => (s.id === swatchId ? { ...s, paint: next } : s)),
  };
}
