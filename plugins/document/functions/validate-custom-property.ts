import type { CustomProperty } from './backstage';

export function validateCustomProperty(prop: CustomProperty): string | null {
  if (!prop.name.trim()) return 'name-required';
  if (prop.type === 'number' && prop.value.trim() !== '' && Number.isNaN(Number(prop.value))) {
    return 'not-a-number';
  }
  if (prop.type === 'date' && prop.value.trim() !== '' && Number.isNaN(Date.parse(prop.value))) {
    return 'not-a-date';
  }
  if (prop.type === 'yes-no' && !['yes', 'no', ''].includes(prop.value.trim().toLowerCase())) {
    return 'not-yes-no';
  }
  return null;
}
