import type { CadProjectedPoint } from './viewport';

/** Window select = fully inside; crossing = intersects the box. */
export function boxSelect(
  points: CadProjectedPoint[],
  box: { x1: number; y1: number; x2: number; y2: number },
  mode: 'window' | 'crossing',
): string[] {
  const [minX, maxX] = [Math.min(box.x1, box.x2), Math.max(box.x1, box.x2)];
  const [minY, maxY] = [Math.min(box.y1, box.y2), Math.max(box.y1, box.y2)];
  return points
    .filter((point) => {
      const r = mode === 'crossing' ? (point.radius ?? 0) : 0;
      return (
        point.x + r >= minX && point.x - r <= maxX && point.y + r >= minY && point.y - r <= maxY
      );
    })
    .map((point) => point.id);
}
