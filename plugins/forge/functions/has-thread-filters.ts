import type { ThreadFilters } from '@dockflow/lib/github-thread-discovery';

/** True when any filter beyond state is set (search API vs list API). */
export function hasThreadFilters(
  filters: Omit<ThreadFilters, 'kind' | 'owner' | 'repo' | 'state'>,
): boolean {
  return Boolean(
    filters.query?.trim() ||
      filters.label?.trim() ||
      filters.assignee?.trim() ||
      filters.author?.trim() ||
      filters.mentioned?.trim() ||
      filters.milestone?.trim() ||
      filters.reviewer?.trim() ||
      filters.draft !== undefined ||
      filters.merged !== undefined,
  );
}
