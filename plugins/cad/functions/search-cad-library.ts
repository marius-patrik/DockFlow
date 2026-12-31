import type { CadLibraryEntry, CadLibraryQuery } from './documents';

function fold(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Search/filter/sort the account library: pinned first, then recent. */
export function searchCadLibrary(
  entries: CadLibraryEntry[],
  query: CadLibraryQuery = {},
): CadLibraryEntry[] {
  const needle = fold((query.search ?? '').trim());
  const filtered = entries.filter((entry) => {
    if (!query.includeTrashed && entry.meta.trashedAt) return false;
    if (!query.includeArchived && entry.meta.projectArchived) return false;
    if (query.project !== undefined && entry.meta.project !== query.project) return false;
    if (query.folder !== undefined && entry.meta.folder !== query.folder) return false;
    if (query.modifiedAfter && entry.updatedAt < query.modifiedAfter) return false;
    if (query.modifiedBefore && entry.updatedAt > query.modifiedBefore) return false;
    if (!needle) return true;
    const haystack = fold(
      [
        entry.name,
        entry.meta.partNumber,
        entry.meta.description,
        entry.meta.project,
        entry.meta.folder,
        entry.materialId ?? '',
        entry.ownerId,
        ...entry.meta.customProperties.map((property) => `${property.name} ${property.value}`),
      ].join(' '),
    );
    return needle.split(/\s+/).every((token) => haystack.includes(token));
  });
  return filtered.sort((a, b) => {
    if (a.meta.pinned !== b.meta.pinned) return a.meta.pinned ? -1 : 1;
    const aSeen = a.meta.lastOpenedAt ?? a.updatedAt;
    const bSeen = b.meta.lastOpenedAt ?? b.updatedAt;
    return bSeen.localeCompare(aSeen);
  });
}
