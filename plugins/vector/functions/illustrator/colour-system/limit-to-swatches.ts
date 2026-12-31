import type { Swatch } from '../model';
import { labDistance } from './lab-distance';

/** Limit guide colours to the nearest swatch in the library. */
export function limitToSwatches(colors: string[], swatches: Swatch[]): string[] {
  const solids = swatches.filter((s) => s.kind === 'process' || s.kind === 'spot');
  if (solids.length === 0) return [...new Set(colors)];
  const limited = colors.map((color) => {
    let best = solids[0]?.color ?? color;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const swatch of solids) {
      const d = labDistance(color, swatch.color);
      if (d < bestDistance) {
        bestDistance = d;
        best = swatch.color;
      }
    }
    return best;
  });
  // Several guide colours can limit to the same swatch; rows render
  // colour-keyed, so duplicates would collide.
  return [...new Set(limited)];
}
