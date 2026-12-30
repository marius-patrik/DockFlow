import type { CadConfiguration, CadDesign } from '../cad-types';

/** Snapshot the current parameter values + suppression as a variant. */
export function snapshotConfiguration(
  document: CadDesign,
  id: string,
  name: string,
): CadConfiguration {
  return {
    id,
    name,
    parameterValues: Object.fromEntries(
      (document.parameters ?? [])
        .filter((parameter) => !parameter.expression)
        .map((parameter) => [parameter.name, parameter.value]),
    ),
    suppressedFeatureIds: document.features
      .filter((feature) => feature.kind !== 'sketch' && feature.suppressed)
      .map((feature) => feature.id),
    componentChoices: Object.fromEntries(
      (document.components ?? []).map((instance) => [instance.id, instance.definitionId]),
    ),
    materialId: document.bodyMaterialId,
    appearanceId: document.bodyAppearanceId,
  };
}
