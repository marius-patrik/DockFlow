import type { WindowRect } from './window-types';

/**
 * Grid rects for arranging floating windows: near-square grid filling
 * the area with `gap` between cells (and at the edges). Floating
 * peers get tiled geometry without joining the grid.
 */
export function floatingGridRects(count: number, area: WindowRect, gap = 8): WindowRect[] {
  if (count <= 0) return [];
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const cellWidth = (area.width - gap * (cols + 1)) / cols;
  const cellHeight = (area.height - gap * (rows + 1)) / rows;
  return Array.from({ length: count }, (_, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    return {
      x: Math.round(area.x + gap + col * (cellWidth + gap)),
      y: Math.round(area.y + gap + row * (cellHeight + gap)),
      width: Math.max(160, Math.round(cellWidth)),
      height: Math.max(120, Math.round(cellHeight)),
    };
  });
}
