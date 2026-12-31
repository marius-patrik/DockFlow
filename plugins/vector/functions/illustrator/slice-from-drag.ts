import { newId, type SliceDef, type VectorDocument } from './model';
import type { DragPoint } from './web-depth';

const snap = (value: number, targets: number[], tolerance: number): number => {
  let best = value;
  let bestDistance = tolerance;
  for (const target of targets) {
    const distance = Math.abs(target - value);
    if (distance <= bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
};

/** Slice tool — any drag direction normalises; edges snap to guides and
 * artboard edges; sub-minimum drags are rejected (null), as Illustrator
 * discards accidental clicks. Numbering continues the document sequence. */
export function sliceFromDrag(
  doc: VectorDocument,
  from: DragPoint,
  to: DragPoint,
  options: { snapTolerance?: number; minSize?: number } = {},
): SliceDef | null {
  const tolerance = options.snapTolerance ?? 6;
  const minSize = options.minSize ?? 4;
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  const xs = [
    board.x,
    board.x + board.width,
    ...doc.guides.filter((g) => g.orientation === 'vertical').map((g) => g.position),
  ];
  const ys = [
    board.y,
    board.y + board.height,
    ...doc.guides.filter((g) => g.orientation === 'horizontal').map((g) => g.position),
  ];
  const x1 = snap(Math.min(from.x, to.x), xs, tolerance);
  const x2 = snap(Math.max(from.x, to.x), xs, tolerance);
  const y1 = snap(Math.min(from.y, to.y), ys, tolerance);
  const y2 = snap(Math.max(from.y, to.y), ys, tolerance);
  if (x2 - x1 < minSize || y2 - y1 < minSize) return null;
  return {
    id: newId('slice'),
    name: `Slice ${doc.slices.length + 1}`,
    x: x1,
    y: y1,
    width: x2 - x1,
    height: y2 - y1,
    type: 'image',
  };
}
