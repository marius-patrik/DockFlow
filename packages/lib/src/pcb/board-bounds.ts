import type { Board } from '@dockflow/lib/pcb/board';

export function boardBounds(board: Board) {
  const points: Array<[number, number]> = [];
  for (const footprint of board.footprints) points.push([footprint.x, footprint.y]);
  for (const track of board.tracks) points.push(track.start, track.end);
  for (const graphic of board.graphics) points.push(graphic.start, graphic.end);
  if (points.length === 0) return { minX: 0, minY: 0, width: 0, height: 0 };
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { minX, minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY };
}
