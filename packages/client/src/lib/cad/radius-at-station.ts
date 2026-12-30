import type { CadFilletStation } from '../cad-types';
import { finite } from './dress-up-finite';

/** Interpolated radius of a station law at `at` (0..1). */
export function radiusAtStation(law: CadFilletStation[], at: number): number {
  if (law.length === 0) return 0;
  const t = Math.min(1, Math.max(0, finite(at, 0)));
  if (t <= (law[0]?.at ?? 0)) return law[0]?.radius ?? 0;
  const last = law[law.length - 1]!;
  if (t >= last.at) return last.radius;
  for (let i = 1; i < law.length; i++) {
    if (t <= (law[i]?.at ?? 0)) {
      const span = (law[i]?.at ?? 0) - (law[i - 1]?.at ?? 0);
      const f = span > 0 ? (t - (law[i - 1]?.at ?? 0)) / span : 0;
      return (law[i - 1]?.radius ?? 0) + f * ((law[i]?.radius ?? 0) - (law[i - 1]?.radius ?? 0));
    }
  }
  return last.radius;
}
