import type { InkStroke } from './draw';
import { strokeBounds } from './stroke-bounds';

/** Segment strokes into characters by horizontal gaps. */
export function segmentStrokes(strokes: InkStroke[]): InkStroke[][] {
  const sorted = [...strokes].sort((a, b) => strokeBounds(a).minX - strokeBounds(b).minX);
  const groups: InkStroke[][] = [];
  for (const stroke of sorted) {
    const bounds = strokeBounds(stroke);
    const last = groups[groups.length - 1];
    if (last) {
      const lastMaxX = Math.max(...last.map((s) => strokeBounds(s).maxX));
      const lastHeight = Math.max(
        ...last.map((s) => strokeBounds(s).maxY - strokeBounds(s).minY),
        1,
      );
      if (bounds.minX - lastMaxX < lastHeight * 0.45) {
        last.push(stroke);
        continue;
      }
    }
    groups.push([stroke]);
  }
  return groups;
}
