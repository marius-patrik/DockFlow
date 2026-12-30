import type { BoardView } from './board-canvas';

export function panBy(view: BoardView, dxPx: number, dyPx: number): BoardView {
  return { ...view, x: view.x + dxPx, y: view.y + dyPx };
}
