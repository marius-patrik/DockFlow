import type { CadDesign, CadFeature } from '../cad-types';
import { featureEditFields } from './feature-edit-fields';

/** Apply edit-dialog values; unknown fields / bad numbers throw. */
export function applyFeatureEdit(
  design: CadDesign,
  featureId: string,
  values: Record<string, number | string | boolean | number[]>,
): { document: CadDesign; changed: string[] } {
  const feature = design.features.find((entry) => entry.id === featureId);
  if (!feature) throw new Error(`unknown CAD feature ${featureId}`);
  const editable = new Map(featureEditFields(feature).map((entry) => [entry.field, entry]));
  const changed: string[] = [];
  const next = { ...feature } as unknown as Record<string, unknown>;
  for (const [field, value] of Object.entries(values)) {
    const spec = editable.get(field);
    if (!spec) throw new Error(`${feature.name}: ${field} is not an editable input`);
    if (spec.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) {
      throw new Error(`${feature.name}.${field} must be a finite number`);
    }
    if (
      spec.type === 'tuple' &&
      (!Array.isArray(value) ||
        value.length !== (spec.value as number[]).length ||
        value.some((entry) => typeof entry !== 'number' || !Number.isFinite(entry)))
    ) {
      throw new Error(
        `${feature.name}.${field} must be ${(spec.value as number[]).length} numbers`,
      );
    }
    if (JSON.stringify(next[field]) !== JSON.stringify(value)) changed.push(field);
    next[field] = value;
  }
  return {
    changed,
    document: {
      ...design,
      features: design.features.map((entry) =>
        entry.id === featureId ? (next as unknown as CadFeature) : entry,
      ),
    },
  };
}
