import { maskValueAt } from './mask-value-at';
import type { BlenderTracking } from './scene-types';
import { clamp } from './tracking-clamp';

export function maskCoverage(
  tracking: BlenderTracking,
  maskId: string,
  frame: number,
  grid = 32,
): number {
  const n = clamp(Math.round(grid), 4, 128);
  let sum = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      sum += maskValueAt(tracking, maskId, frame, { x: (x + 0.5) / n, y: (y + 0.5) / n });
  return sum / (n * n);
}
