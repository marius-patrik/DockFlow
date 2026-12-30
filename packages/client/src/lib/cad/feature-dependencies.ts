import type { CadDesign } from '../cad-types';

function collectReferencedIds(value: unknown, known: Set<string>, into: Set<string>): void {
  if (typeof value === 'string') {
    if (known.has(value)) into.add(value);
  } else if (Array.isArray(value)) {
    for (const entry of value) collectReferencedIds(entry, known, into);
  } else if (value && typeof value === 'object') {
    for (const entry of Object.values(value)) collectReferencedIds(entry, known, into);
  }
}

/** Feature id → ids of features its stored inputs reference. */
export function featureDependencies(design: CadDesign): Record<string, string[]> {
  const known = new Set(design.features.map((feature) => feature.id));
  const result: Record<string, string[]> = {};
  for (const feature of design.features) {
    const found = new Set<string>();
    for (const [field, value] of Object.entries(feature)) {
      if (field === 'id' || field === 'name') continue;
      collectReferencedIds(value, known, found);
    }
    found.delete(feature.id);
    result[feature.id] = [...found];
  }
  return result;
}
