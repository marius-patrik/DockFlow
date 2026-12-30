import type { CadCustomProperty } from '../cad-types';

/** Validate custom property values against their declared kind. */
export function validateCustomProperties(
  properties: CadCustomProperty[],
): Array<{ name: string; error: string }> {
  const errors: Array<{ name: string; error: string }> = [];
  for (const property of properties) {
    const value = property.value.trim();
    if (property.kind === 'number' && value !== '' && !Number.isFinite(Number(value))) {
      errors.push({ name: property.name, error: 'not a number' });
    } else if (property.kind === 'date' && value !== '' && Number.isNaN(Date.parse(value))) {
      errors.push({ name: property.name, error: 'not a date' });
    } else if (property.kind === 'yes-no' && !['', 'yes', 'no'].includes(value.toLowerCase())) {
      errors.push({ name: property.name, error: 'must be yes or no' });
    }
  }
  return errors;
}
