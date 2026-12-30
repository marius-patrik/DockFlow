import { grayscaleHex } from '../grayscale-hex';
import { hexToLab } from '../hex-to-lab';
import { mapDocumentColors } from '../map-document-colors';
import { newId, type Paint, type Swatch, type VectorDocument } from '../model';
import { paintBaseColor } from '../paint-base-color';
import { usedColors } from '../used-colors';
import { mapNodePaints } from './map-node-paints';
import { round2 } from './round2';

export function convertColors(
  doc: VectorDocument,
  target: 'grayscale' | 'spot' | 'process',
): VectorDocument {
  if (target === 'grayscale') return mapDocumentColors(doc, grayscaleHex);
  if (target === 'process') {
    return {
      ...doc,
      swatches: doc.swatches.map((s) =>
        s.kind === 'spot' && !s.registration
          ? { ...s, kind: 'process' as const, global: false }
          : s,
      ),
    };
  }
  // Spot: every used colour becomes a global spot swatch, paints link to it.
  const colors = usedColors(doc);
  const swatches = [...doc.swatches];
  const byColor = new Map<string, Swatch>();
  for (const color of colors) {
    let swatch = swatches.find((s) => s.kind === 'spot' && s.color.toLowerCase() === color);
    if (!swatch) {
      const lab = hexToLab(color);
      swatch = {
        id: newId('swatch'),
        name: `Spot ${color.toUpperCase()}`,
        color,
        kind: 'spot',
        global: true,
        colorMode: 'lab',
        values: [round2(lab.l), round2(lab.a), round2(lab.b)],
        alternate: { mode: 'lab', values: [round2(lab.l), round2(lab.a), round2(lab.b)] },
      };
      swatches.push(swatch);
    }
    byColor.set(color, swatch);
  }
  const linkPaint = (paint: Paint): Paint => {
    if (paint.type === 'solid') {
      const base = paintBaseColor(paint, doc.swatches)?.toLowerCase();
      const swatch = base ? byColor.get(base) : undefined;
      return swatch
        ? { type: 'solid', color: swatch.color, swatchId: swatch.id, tint: 100 }
        : paint;
    }
    if (paint.type === 'gradient')
      return {
        ...paint,
        stops: paint.stops.map((s) => {
          const swatch = byColor.get(s.color.toLowerCase());
          return swatch ? { ...s, color: swatch.color, swatchId: swatch.id } : s;
        }),
      };
    return paint;
  };
  return {
    ...doc,
    swatches,
    nodes: mapNodePaints(doc.nodes, linkPaint),
    symbols: doc.symbols.map((symbol) => ({
      ...symbol,
      nodes: mapNodePaints(symbol.nodes, linkPaint),
    })),
  };
}
