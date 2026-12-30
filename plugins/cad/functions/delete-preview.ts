import type { CadDesign } from '../cad-types';
import { deleteFeatureWithHealing } from './delete-feature-with-healing';
import { featureDependencies } from './feature-dependencies';

/** Dry-run delete: exactly what the pre-delete prompt must show. */
export function deletePreview(
  design: CadDesign,
  featureId: string,
): { healed: string[]; dependents: string[] } {
  const { healed } = deleteFeatureWithHealing(design, featureId);
  const dependencies = featureDependencies(design);
  const dependents = design.features
    .filter((feature) => (dependencies[feature.id] ?? []).includes(featureId))
    .map((feature) => feature.name);
  return { healed, dependents };
}
