import type { SavedThreadFilter } from '@dockflow/lib/panel-ux/parse-saved-thread-filters';

/** Remove one saved filter by kind + name; other kinds stay. */
export function removeSavedThreadFilter(
  filters: readonly SavedThreadFilter[],
  kind: 'issue' | 'pull',
  name: string,
): SavedThreadFilter[] {
  return filters.filter(
    (filter) => !(filter.kind === kind && filter.name.toLowerCase() === name.toLowerCase()),
  );
}
