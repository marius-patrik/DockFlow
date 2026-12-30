import type { CadDesign } from '../cad-types';
import { bodyMaterial } from './body-material';
import { findMaterial } from './find-material';
import { massGrams } from './mass-grams';
import type { CadMassEntry } from './materials';

/** Per-entry + total mass with mass-weighted centroid (assembly §8). */
export function massAnalysis(design: CadDesign, entries: CadMassEntry[]) {
  const rows = entries.map((entry) => {
    const material = entry.materialId
      ? findMaterial(design, entry.materialId)
      : bodyMaterial(design);
    return {
      id: entry.id,
      volumeMm3: entry.volumeMm3,
      materialId: material?.id ?? null,
      materialName: material?.name ?? null,
      massGrams: massGrams(entry.volumeMm3, material),
      centroid: entry.centroid ?? null,
    };
  });
  const totalMassGrams = rows.reduce((sum, row) => sum + (row.massGrams ?? 0), 0);
  let weightedCentroid: [number, number, number] | null = null;
  if (totalMassGrams > 0 && rows.every((row) => row.centroid && row.massGrams !== null)) {
    weightedCentroid = [0, 1, 2].map(
      (axis) =>
        rows.reduce((sum, row) => sum + (row.massGrams ?? 0) * (row.centroid?.[axis] ?? 0), 0) /
        totalMassGrams,
    ) as [number, number, number];
  }
  return { rows, totalMassGrams, weightedCentroid };
}
