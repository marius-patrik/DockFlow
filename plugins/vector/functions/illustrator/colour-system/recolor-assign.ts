import { mapDocumentColors } from '../map-document-colors';
import type { Paint, VectorDocument } from '../model';
import { tintHex } from '../tint-hex';
import type { RecolorAssignOptions } from './colour-system-types';
import { mapNodePaints } from './map-node-paints';

export function recolorAssign(
  doc: VectorDocument,
  mapping: Record<string, string>,
  options: RecolorAssignOptions = {},
): VectorDocument {
  const lower = new Map(
    Object.entries(mapping).map(([k, v]) => [k.toLowerCase(), v.toLowerCase()]),
  );
  const mapColor = (color: string): string => {
    const exact = lower.get(color.toLowerCase());
    if (exact) return exact;
    if (options.preserveTints) {
      // A tint of a mapped colour maps to the same tint of its target.
      for (const [from, to] of lower) {
        for (const tint of [90, 80, 70, 60, 50, 40, 30, 20, 10]) {
          if (tintHex(from, tint).toLowerCase() === color.toLowerCase()) return tintHex(to, tint);
        }
      }
    }
    return color;
  };
  if (!options.preserveSpotGlobal) return mapDocumentColors(doc, mapColor);
  // Linked global/spot paints keep identity; their swatch recolours instead.
  const swatches = doc.swatches.map((s) =>
    s.global || s.kind === 'spot' ? { ...s, color: mapColor(s.color) } : s,
  );
  const linked = new Set(swatches.filter((s) => s.global || s.kind === 'spot').map((s) => s.id));
  const mapPaint = (paint: Paint): Paint => {
    if (paint.type === 'solid')
      return paint.swatchId && linked.has(paint.swatchId)
        ? paint
        : { ...paint, color: mapColor(paint.color), swatchId: undefined };
    if (paint.type === 'gradient')
      return {
        ...paint,
        stops: paint.stops.map((s) =>
          s.swatchId && linked.has(s.swatchId)
            ? s
            : { ...s, color: mapColor(s.color), swatchId: undefined },
        ),
      };
    if (paint.type === 'pattern')
      return {
        ...paint,
        foreground: mapColor(paint.foreground),
        background: paint.background ? mapColor(paint.background) : null,
      };
    return paint;
  };
  return {
    ...doc,
    swatches,
    nodes: mapNodePaints(doc.nodes, mapPaint),
    symbols: doc.symbols.map((symbol) => ({
      ...symbol,
      nodes: mapNodePaints(symbol.nodes, mapPaint),
    })),
  };
}
