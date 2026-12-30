import { type BrushDef, type BrushKind, defaultBrush, type VectorDocument } from '../model';
import { artworkFromNodes } from './artwork-from-nodes';

/** Create a brush: from selected artwork, or from scratch (calligraphic/bristle). */
export function createBrush(
  doc: VectorDocument,
  kind: BrushKind,
  name: string,
  sourceIds: string[] = [],
): { document: VectorDocument; brush: BrushDef } {
  const brush = defaultBrush(kind, name);
  if (kind === 'scatter' || kind === 'art' || kind === 'pattern') {
    const artwork = artworkFromNodes(doc.nodes.filter((n) => sourceIds.includes(n.id)));
    if (artwork) brush.artwork = artwork;
  }
  return { document: { ...doc, brushes: [...doc.brushes, brush] }, brush };
}
