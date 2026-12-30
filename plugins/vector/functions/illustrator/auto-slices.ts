import { newId, type SliceDef, type VectorDocument } from './model';

/** Auto slices: the artboard regions not covered by user slices, cut on
 * the user slices' edge lines (Illustrator auto-slice complement). */
export function autoSlices(doc: VectorDocument): SliceDef[] {
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  const xs = [
    ...new Set([
      board.x,
      board.x + board.width,
      ...doc.slices.flatMap((s) => [s.x, s.x + s.width]),
    ]),
  ]
    .filter((x) => x >= board.x && x <= board.x + board.width)
    .sort((a, b) => a - b);
  const ys = [
    ...new Set([
      board.y,
      board.y + board.height,
      ...doc.slices.flatMap((s) => [s.y, s.y + s.height]),
    ]),
  ]
    .filter((y) => y >= board.y && y <= board.y + board.height)
    .sort((a, b) => a - b);
  const result: SliceDef[] = [];
  for (let row = 0; row < ys.length - 1; row++) {
    for (let col = 0; col < xs.length - 1; col++) {
      const cell = {
        x: xs[col] ?? board.x,
        y: ys[row] ?? board.y,
        width: (xs[col + 1] ?? board.x) - (xs[col] ?? board.x),
        height: (ys[row + 1] ?? board.y) - (ys[row] ?? board.y),
      };
      const covered = doc.slices.some(
        (s) =>
          cell.x >= s.x &&
          cell.y >= s.y &&
          cell.x + cell.width <= s.x + s.width &&
          cell.y + cell.height <= s.y + s.height,
      );
      if (!covered && cell.width > 0 && cell.height > 0) {
        result.push({
          id: newId('slice'),
          name: `Auto ${result.length + 1}`,
          ...cell,
          type: 'image',
        });
      }
    }
  }
  return result;
}
