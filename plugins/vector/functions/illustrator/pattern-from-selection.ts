import { defaultPatternPaint } from './default-pattern-paint';
import {
  newId,
  nodeBounds,
  type Paint,
  type PatternPaint,
  type Swatch,
  type VectorDocument,
} from './model';
import type { Bounds } from './patterns';
import { translateNode } from './patterns-translate-node';

/** Pattern maker: snapshot selection as tile artwork + pattern swatch.
 * A tile-bounds object (no fill/stroke rect named "Pattern Tile") in
 * the selection defines the tile; otherwise selection bounds do. */
export function patternFromSelection(
  doc: VectorDocument,
  nodeIds: string[],
  name = 'New Pattern',
): { document: VectorDocument; swatch: Swatch; paint: PatternPaint } {
  const selected = doc.nodes.filter((n) => nodeIds.includes(n.id));
  if (selected.length === 0) throw new Error('Select artwork to make a pattern from');
  const tileBoundsNode = selected.find((n) => n.name === 'Pattern Tile');
  const artworkNodes = selected.filter((n) => n !== tileBoundsNode);
  const bounds = tileBoundsNode
    ? nodeBounds(tileBoundsNode)
    : (artworkNodes.reduce<Bounds | null>((acc, n) => {
        const b = nodeBounds(n);
        if (!acc) return b;
        const x = Math.min(acc.x, b.x);
        const y = Math.min(acc.y, b.y);
        return {
          x,
          y,
          width: Math.max(acc.x + acc.width, b.x + b.width) - x,
          height: Math.max(acc.y + acc.height, b.y + b.height) - y,
        };
      }, null) ?? { x: 0, y: 0, width: 48, height: 48 });
  const artwork = artworkNodes.map((n) => translateNode(n, -bounds.x, -bounds.y));
  const swatch: Swatch = {
    id: newId('swatch'),
    name,
    color: '#808080',
    kind: 'pattern',
    global: true,
    paint: undefined,
  } as Swatch;
  const paint = defaultPatternPaint({
    tileWidth: Math.max(2, Math.round(bounds.width * 100) / 100),
    tileHeight: Math.max(2, Math.round(bounds.height * 100) / 100),
    scale: Math.max(2, Math.round(bounds.width * 100) / 100),
    artwork,
    swatchId: swatch.id,
    background: null,
  });
  (swatch as { paint?: Paint }).paint = paint;
  return { document: { ...doc, swatches: [...doc.swatches, swatch] }, swatch, paint };
}
