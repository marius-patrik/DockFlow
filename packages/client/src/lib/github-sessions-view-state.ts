/**
 * View state for the sessions / security-log handoff
 * (PLAN row 58, .agents/notes/requirements/github.md §1).
 *
 * The handoff is two links to the connected host's own pages, so a
 * failed background refresh must never take working links away: once
 * a handoff has loaded, it stays rendered (marked refreshing while a
 * re-check runs, and carrying the refresh failure as a notice) until
 * a newer handoff replaces it. Only a first load with no handoff at
 * all is a loading or error state. This also gives the section an
 * honest manual refresh — reconnecting GitHub on another host is
 * re-checked in place instead of needing a panel remount.
 */

export interface GithubSessionsQueryState<TData> {
  isPending: boolean;
  isFetching: boolean;
  data: TData | undefined;
  error: unknown;
}

export type GithubSessionsViewState<TData> =
  | { kind: 'loading' }
  | { kind: 'error'; error: unknown }
  | {
      kind: 'ready';
      data: TData;
      /** A re-check is in flight; the shown handoff is the last good one. */
      refreshing: boolean;
      /** Last failed re-check, or null when it succeeded. */
      refreshError: unknown;
    };

export function githubSessionsViewState<TData>(
  query: GithubSessionsQueryState<TData>,
): GithubSessionsViewState<TData> {
  if (query.data !== undefined) {
    return {
      kind: 'ready',
      data: query.data,
      refreshing: query.isFetching,
      refreshError: query.error ?? null,
    };
  }
  if (query.error) return { kind: 'error', error: query.error };
  return { kind: 'loading' };
}
