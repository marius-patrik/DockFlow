import type { CadGenerativeManufacturing } from '../cad-types';
import type { Vec3 } from './generative';
import { manufacturingFilter } from './manufacturing-filter';

/** Share of kept (density > 0.5) material passing the method filter. */
export function manufacturability(
  manufacturing: CadGenerativeManufacturing,
  densities: number[],
  centres: number[],
  size: Vec3,
): number {
  if (manufacturing.method === 'unrestricted') return 1;
  const ones = densities.map(() => 1);
  const filtered = manufacturingFilter(manufacturing, densities, ones, centres, size);
  let kept = 0;
  let passing = 0;
  densities.forEach((density, e) => {
    if (density > 0.5) {
      kept++;
      if ((filtered[e] ?? 0) > 0.5) passing++;
    }
  });
  return kept === 0 ? 1 : passing / kept;
}
