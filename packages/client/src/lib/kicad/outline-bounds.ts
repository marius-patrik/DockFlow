import type { Board } from './board';

export function outlineBounds(board: Board): [number, number, number, number] | null {
  const outline = board.graphics.filter((graphic) => graphic.layer === 'Edge.Cuts');
  if (outline.length === 0) return null;
  const xs = outline.flatMap((graphic) => [graphic.start[0], graphic.end[0]]);
  const ys = outline.flatMap((graphic) => [graphic.start[1], graphic.end[1]]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
