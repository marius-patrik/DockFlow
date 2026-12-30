import { normalizeGithubHostname } from './normalize-github-hostname';

/**
 * Hostname of a persisted GitHub connection (PLAN row 58 sessions
 * handoff chain).
 *
 * An empty field in the connect form means github.com, but a stored
 * connection row is written only after a successful auth against a
 * concrete host, so a blank persisted hostname is corruption, not a
 * dotcom connection. Resolving it to github.com would point the
 * sessions/security-log handoff — and the stored token's API base —
 * at the wrong host for a GHES user. Fail closed: blank resolves to
 * null (no usable stored connection); a present hostname goes
 * through the same validation as every other GitHub URL, so
 * loopback/private/junk values throw for the caller to refuse.
 */
export function resolveGithubStoredHostname(hostname: string | null | undefined): string | null {
  if (!hostname?.trim()) return null;
  return normalizeGithubHostname(hostname);
}
