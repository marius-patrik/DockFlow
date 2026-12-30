/**
 * Error classification for the sessions / security-log handoff
 * (PLAN row 58, .agents/notes/requirements/github.md §1).
 *
 * The handoff query fails in two very different ways. "GitHub is
 * not connected" (the server's PRECONDITION_FAILED from
 * githubClient) is a normal state, not a panel failure: retrying
 * cannot fix it, and rendering it as a destructive error tells the
 * user something broke when they simply have not connected yet.
 * An expired Dockflow sign-in (UNAUTHORIZED) is likewise not
 * retryable. Everything else — network, upstream 5xx, rate limit —
 * is transient and may succeed on a bounded retry.
 *
 * The tRPC code is authoritative; the message fallback only covers
 * a server old enough not to send one, and matches the server's
 * exact not-connected wording rather than any mention of
 * "connected".
 */

export type GithubSessionsErrorKind = 'not-connected' | 'unauthorized' | 'transient';

export interface GithubSessionsErrorState {
  kind: GithubSessionsErrorKind;
  /** True only when re-running the query could plausibly succeed. */
  retryable: boolean;
}

export function classifyGithubSessionsError(error: unknown): GithubSessionsErrorState {
  const candidate = (error ?? {}) as {
    data?: { code?: string } | undefined;
    message?: string;
  };
  const code = candidate.data?.code;
  if (code === 'PRECONDITION_FAILED') return { kind: 'not-connected', retryable: false };
  if (code === 'UNAUTHORIZED') return { kind: 'unauthorized', retryable: false };
  if (!code && /^GitHub is not connected\b/.test(candidate.message ?? '')) {
    return { kind: 'not-connected', retryable: false };
  }
  return { kind: 'transient', retryable: true };
}
