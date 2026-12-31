import type { PerspectiveGrid, Vec } from './model';
import { planePoint } from './plane-point';
import { planeQuad } from './plane-quad';

/** Grid line segments for rendering the perspective grid overlay. */
export function perspectiveGridLines(
  grid: PerspectiveGrid,
  artboard: { x: number; y: number; width: number; height: number },
): { plane: string; from: Vec; to: Vec }[] {
  const lines: { plane: string; from: Vec; to: Vec }[] = [];
  const steps = Math.max(2, Math.min(40, Math.round(artboard.width / Math.max(8, grid.spacing))));
  for (const plane of ['left', 'right', 'horizontal'] as const) {
    const quad = planeQuad(grid, plane, artboard);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      lines.push({ plane, from: planePoint(quad, t, 0), to: planePoint(quad, t, 1) });
      lines.push({ plane, from: planePoint(quad, 0, t), to: planePoint(quad, 1, t) });
    }
  }
  lines.push({
    plane: 'horizon',
    from: { x: artboard.x - artboard.width, y: grid.horizonY },
    to: { x: artboard.x + artboard.width * 2, y: grid.horizonY },
  });
  return lines;
}
