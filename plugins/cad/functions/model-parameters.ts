import type { CadDesign } from '../cad-types';
import type { CadModelParameter } from './history';

/** Every numeric feature input as a model parameter (parity §9). */
export function modelParameters(document: CadDesign): CadModelParameter[] {
  const entries: CadModelParameter[] = [];
  for (const feature of document.features) {
    if (feature.kind === 'sketch') continue;
    for (const [field, value] of Object.entries(feature)) {
      if (typeof value !== 'number') continue;
      const key = `${feature.id}.${field}`;
      entries.push({
        featureId: feature.id,
        featureName: feature.name,
        field,
        name: document.modelParameterNames?.[key] ?? `${feature.name}.${field}`,
        value,
        expression: feature.expressions?.[field],
      });
    }
  }
  return entries;
}
