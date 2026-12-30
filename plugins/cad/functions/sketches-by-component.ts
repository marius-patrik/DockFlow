import type { CadDesign, CadSketchFeature } from '../cad-types';

/** Sketches grouped by owning component (absent componentId = root). */
export function sketchesByComponent(
  design: CadDesign,
): Array<{ componentId: string | null; sketches: CadSketchFeature[] }> {
  const groups = new Map<string | null, CadSketchFeature[]>();
  for (const f of design.features) {
    if (f.kind !== 'sketch') continue;
    const key = f.componentId ?? null;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return [...groups.entries()].map(([componentId, sketches]) => ({ componentId, sketches }));
}
