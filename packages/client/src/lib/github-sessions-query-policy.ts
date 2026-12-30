/**
 * Query policy for the sessions / security-log handoff
 * (PLAN row 58, .agents/notes/requirements/github.md §1).
 *
 * The handoff names the connected GitHub host and links to the pages
 * where sessions are revoked, so it must never be served from the
 * app-wide cache defaults (30s stale, 5min gc, no focus refetch):
 * disconnecting GitHub — or reconnecting to a different GHES host —
 * in another tab, window or surface would otherwise leave links to
 * the previous host rendered here, pointing a security action at a
 * host the user is no longer connected to. The handoff therefore
 * re-verifies the connection on every mount, window focus and
 * reconnect, and is dropped from cache on unmount instead of being
 * replayed on the next open. The server check is a local
 * connection lookup (no GitHub API call), so re-verifying is cheap.
 * Retry behaviour is deliberately not set here; it belongs to the
 * sessions error classification.
 */

export interface GithubSessionsQueryPolicy {
  staleTime: 0;
  gcTime: 0;
  refetchOnMount: 'always';
  refetchOnWindowFocus: 'always';
  refetchOnReconnect: 'always';
}

/** Fresh object per call, so no caller can weaken another's policy. */
export function githubSessionsQueryPolicy(): GithubSessionsQueryPolicy {
  return {
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
  };
}
