import type { CadBodyResult } from '../cad-types';

/** Per-body properties readout: volume, area, mass, centroid, inertia. */
export function bodyProperties(row: CadBodyResult) {
  return {
    bodyId: row.bodyId,
    name: row.name,
    kind: row.kind,
    volumeMm3: row.mass.volume,
    areaMm2: row.mass.area,
    massGrams: row.massGrams,
    materialId: row.materialId ?? null,
    centroid: row.mass.centroid,
    inertiaMm5: row.mass.inertia,
    bbox: row.mass.bbox,
  };
}
