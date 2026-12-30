import { definePerspectiveGrid } from './define-perspective-grid';
import type { PerspectiveGrid, Vec } from './model';
import { clamp } from './view-system-clamp';

/**
 * Move a vanishing point / horizon handle. Locked grid refuses all
 * moves; lock-station-point keeps the horizon (station height) fixed
 * while vanishing points slide along it.
 */
export function movePerspectiveHandle(
  grid: PerspectiveGrid,
  handle: 'left' | 'right' | 'vertical' | 'horizon',
  to: Vec,
): PerspectiveGrid {
  if (grid.locked) return grid;
  const point = { x: clamp(to.x, -100000, 100000), y: clamp(to.y, -100000, 100000) };
  if (handle === 'horizon') {
    if (grid.lockStationPoint) return grid;
    const dy = point.y - grid.horizonY;
    return definePerspectiveGrid(grid, {
      horizonY: point.y,
      vanishingLeft: { ...grid.vanishingLeft, y: grid.vanishingLeft.y + dy },
      vanishingRight: { ...grid.vanishingRight, y: grid.vanishingRight.y + dy },
    });
  }
  const key =
    handle === 'left'
      ? 'vanishingLeft'
      : handle === 'right'
        ? 'vanishingRight'
        : 'vanishingVertical';
  const moved =
    grid.lockStationPoint && handle !== 'vertical' ? { x: point.x, y: grid[key].y } : point;
  return definePerspectiveGrid(grid, { [key]: moved });
}
