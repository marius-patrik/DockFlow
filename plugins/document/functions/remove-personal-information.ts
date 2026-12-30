import { type CustomProperty, type DocumentProperties, PERSONAL_CUSTOM } from './backstage';

/**
 * Word "Remove personal information on save": author/manager/company and
 * personal custom properties are stripped; title/subject/keywords stay.
 */
export function removePersonalInformation(
  properties: DocumentProperties,
  custom: CustomProperty[],
): { properties: DocumentProperties; custom: CustomProperty[]; removed: string[] } {
  const removed: string[] = [];
  const next = { ...properties };
  for (const field of ['author', 'manager', 'company'] as const) {
    if (next[field]) removed.push(field);
    next[field] = '';
  }
  const kept = custom.filter((prop) => {
    if (PERSONAL_CUSTOM.test(prop.name)) {
      removed.push(prop.name);
      return false;
    }
    return true;
  });
  return { properties: next, custom: kept, removed };
}
