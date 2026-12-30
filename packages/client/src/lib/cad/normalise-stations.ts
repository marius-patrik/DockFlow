import type { CadFilletStation } from '../cad-types';
import { finite } from './dress-up-finite';

/** Sorted, deduped (last wins), clamped station law; junk dropped. */
export function normaliseStations(
  stations: CadFilletStation[] | undefined,
  warnings: string[],
): CadFilletStation[] {
  if (!Array.isArray(stations)) return [];
  const byAt = new Map<number, number>();
  for (const station of stations.slice(0, 64)) {
    const at = finite(station?.at, Number.NaN);
    const radius = finite(station?.radius, Number.NaN);
    if (!Number.isFinite(at) || !Number.isFinite(radius) || radius <= 0) {
      warnings.push('dropped junk fillet station');
      continue;
    }
    byAt.set(Math.min(1, Math.max(0, at)), radius);
  }
  return [...byAt.entries()]
    .sort((a, b) => a[0] - b[0])
    .slice(0, 16)
    .map(([at, radius]) => ({ at, radius }));
}
