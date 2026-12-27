import type { MetadataFieldMap } from './types';

export interface MetadataConflict {
  field: string;
  fileValue: string | number | boolean | string[] | null;
  databaseValue: string | number | boolean | string[] | null;
}

function comparable(value: MetadataFieldMap[string]): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.join('\u0000').toLowerCase();
  return String(value).trim().toLowerCase();
}

function isEmpty(value: MetadataFieldMap[string]): boolean {
  return comparable(value) === '' || value === false || value === 0;
}

/**
 * Fields where the file tag snapshot and the database disagree. Only
 * non-empty file values conflict — an absent tag never argues with a
 * database override.
 */
export function metadataConflicts(
  file: MetadataFieldMap,
  database: MetadataFieldMap,
): MetadataConflict[] {
  const conflicts: MetadataConflict[] = [];
  for (const field of Object.keys(file).sort()) {
    const fileValue = file[field] ?? null;
    if (isEmpty(fileValue)) continue;
    const databaseValue = database[field] ?? null;
    if (comparable(fileValue) === comparable(databaseValue)) continue;
    conflicts.push({ field, fileValue, databaseValue });
  }
  return conflicts;
}
