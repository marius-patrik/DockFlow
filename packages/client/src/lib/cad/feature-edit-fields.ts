import type { CadFeature } from '../cad-types';
import type { CadFeatureEditField } from './history-depth';

/** Stored scalar/tuple inputs of a feature, for the edit dialog. */
export function featureEditFields(feature: CadFeature): CadFeatureEditField[] {
  const fields: CadFeatureEditField[] = [];
  for (const [field, value] of Object.entries(feature)) {
    if (field === 'id' || field === 'kind') continue;
    if (typeof value === 'number' && Number.isFinite(value)) {
      fields.push({ field, type: 'number', value });
    } else if (typeof value === 'string') {
      fields.push({ field, type: 'string', value });
    } else if (typeof value === 'boolean') {
      fields.push({ field, type: 'boolean', value });
    } else if (
      Array.isArray(value) &&
      value.length >= 2 &&
      value.length <= 4 &&
      value.every((entry) => typeof entry === 'number' && Number.isFinite(entry))
    ) {
      fields.push({ field, type: 'tuple', value: [...(value as number[])] });
    }
  }
  return fields;
}
