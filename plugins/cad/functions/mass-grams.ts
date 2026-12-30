import type { CadPhysicalMaterial } from '../cad-types';

/** Mass in grams: volume mm³ → cm³ × density g/cm³. */
export function massGrams(volumeMm3: number, material: CadPhysicalMaterial | null): number | null {
  if (!material || !Number.isFinite(volumeMm3)) return null;
  return (Math.abs(volumeMm3) / 1000) * material.density;
}
