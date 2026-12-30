import type { SavedThreadFilter } from '@dockflow/lib/panel-ux/parse-saved-thread-filters';

/** Insert or replace (same kind + case-insensitive name), newest first. */
export function upsertSavedThreadFilter(
  filters: readonly SavedThreadFilter[],
  entry: SavedThreadFilter,
): SavedThreadFilter[] {
  const name = entry.name.trim();
  const rest = filters.filter(
    (filter) => !(filter.kind === entry.kind && filter.name.toLowerCase() === name.toLowerCase()),
  );
  return [{ ...entry, name }, ...rest];
}
