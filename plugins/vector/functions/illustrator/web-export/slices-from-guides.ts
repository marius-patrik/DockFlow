import { newId, type SliceDef, type VectorDocument } from '../model';

/** Slices from guides: the grid cells the guides cut the artboard into. */
export function slicesFromGuides(doc: VectorDocument): SliceDef[] {
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  const xs = [
    board.x,
    ...doc.guides
      .filter((g) => g.orientation === 'vertical')
      .map((g) => g.position)
      .filter((x) => x > board.x && x < board.x + board.width)
      .sort((a, b) => a - b),
    board.x + board.width,
  ];
  const ys = [
    board.y,
    ...doc.guides
      .filter((g) => g.orientation === 'horizontal')
      .map((g) => g.position)
      .filter((y) => y > board.y && y < board.y + board.height)
      .sort((a, b) => a - b),
    board.y + board.height,
  ];
  const slices: SliceDef[] = [];
  for (let r = 0; r < ys.length - 1; r++) {
    for (let c = 0; c < xs.length - 1; c++) {
      slices.push({
        id: newId('slice'),
        name: `Slice ${r + 1}-${c + 1}`,
        x: xs[c] ?? board.x,
        y: ys[r] ?? board.y,
        width: (xs[c + 1] ?? 0) - (xs[c] ?? 0),
        height: (ys[r + 1] ?? 0) - (ys[r] ?? 0),
        type: 'image',
      });
    }
  }
  return slices;
}
