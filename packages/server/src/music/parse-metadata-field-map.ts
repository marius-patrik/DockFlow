import type { MetadataFieldMap } from '@dockflow/plugin-music/functions/music-metadata-depth/index';

/** Junk-repair a stored file-metadata snapshot into a field map. */
export function parseMetadataFieldMap(value: unknown): MetadataFieldMap {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const map: MetadataFieldMap = {};
  for (const [field, entry] of Object.entries(value)) {
    if (
      entry === null ||
      typeof entry === 'string' ||
      typeof entry === 'number' ||
      typeof entry === 'boolean'
    ) {
      map[field] = entry;
    } else if (Array.isArray(entry) && entry.every((item) => typeof item === 'string')) {
      map[field] = entry;
    }
  }
  return map;
}
