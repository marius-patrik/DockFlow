import type { CadVec3 } from './viewport-types';

/** Minimum distance between two point sets (bounded scan). */
export function minDistanceBetween(
  a: CadVec3[],
  b: CadVec3[],
): { distance: number; aIndex: number; bIndex: number } | null {
  if (a.length === 0 || b.length === 0) return null;
  let best = { distance: Infinity, aIndex: 0, bIndex: 0 };
  const cap = 2000;
  for (let i = 0; i < Math.min(a.length, cap); i++) {
    for (let j = 0; j < Math.min(b.length, cap); j++) {
      const distance = Math.hypot(
        (a[i]?.[0] ?? 0) - (b[j]?.[0] ?? 0),
        (a[i]?.[1] ?? 0) - (b[j]?.[1] ?? 0),
        (a[i]?.[2] ?? 0) - (b[j]?.[2] ?? 0),
      );
      if (distance < best.distance) best = { distance, aIndex: i, bIndex: j };
    }
  }
  return best;
}
