import type { Appearance, Paint, VectorDocument, VectorNode } from './model';

// --- Document colour operations ------------------------------------------
function mapPaintColors(paint: Paint, fn: (color: string) => string): Paint {
  if (paint.type === 'solid') return { ...paint, color: fn(paint.color), swatchId: undefined };
  if (paint.type === 'gradient') {
    return {
      ...paint,
      stops: paint.stops.map((s) => ({ ...s, color: fn(s.color), swatchId: undefined })),
    };
  }
  if (paint.type === 'pattern') {
    return {
      ...paint,
      foreground: fn(paint.foreground),
      background: paint.background ? fn(paint.background) : null,
    };
  }
  return paint;
}

export function mapDocumentColors(
  doc: VectorDocument,
  fn: (color: string) => string,
): VectorDocument {
  const mapAppearance = (appearance: Appearance): Appearance => ({
    ...appearance,
    items: appearance.items.map((item) => ({ ...item, paint: mapPaintColors(item.paint, fn) })),
  });
  const mapNode = (node: VectorNode): VectorNode => {
    const mapped = { ...node, appearance: mapAppearance(node.appearance) };
    if (mapped.kind === 'group') {
      return {
        ...mapped,
        children: mapped.children.map(mapNode),
        opacityMask: mapped.opacityMask
          ? { ...mapped.opacityMask, nodes: mapped.opacityMask.nodes.map(mapNode) }
          : undefined,
      };
    }
    return mapped;
  };
  return {
    ...doc,
    nodes: doc.nodes.map(mapNode),
    symbols: doc.symbols.map((symbol) => ({ ...symbol, nodes: symbol.nodes.map(mapNode) })),
    brushes: doc.brushes.map((brush) => ({
      ...brush,
      artwork: brush.artwork
        ? { ...brush.artwork, appearance: mapAppearance(brush.artwork.appearance) }
        : undefined,
    })),
  };
}
