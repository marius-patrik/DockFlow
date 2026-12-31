import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  githubSecurityLogUrl,
  githubSessionsUrl,
  normalizeGithubHostname,
} from '@dockflow/lib/github-enterprise';

/**
 * Client-side validation of the sessions / security-log handoff
 * (PLAN row 58, .agents/requirements/github.md §1).
 *
 * Listing and revoking sessions are web-only (GitHub has no
 * user-token API), so the account section renders two external
 * links supplied by the server. Those hrefs are a trust boundary:
 * a misconfigured or compromised server must not be able to point
 * "Open sessions on GitHub" at an arbitrary origin — the sessions
 * page is exactly where a user revokes devices, so a lookalike
 * target is a credential-phishing vector. The payload is therefore
 * re-derived here: the hostname must validate through the same
 * engine as every other GitHub URL (loopback/private refused), and
 * both URLs must match the canonical https URLs for that host
 * byte-for-byte, which rejects http downgrades, off-host links,
 * extra paths/queries and non-https schemes. `apiAvailable` must
 * stay explicitly false — if a server ever claims an API exists,
 * the UI must not silently keep presenting links as the feature.
 */

export interface GithubSessionsHandoffPayload {
  apiAvailable: boolean;
  hostname: string;
  sessionsUrl: string;
  securityLogUrl: string;
}

export type GithubSessionsLinks =
  | { ok: true; hostname: string; sessionsUrl: string; securityLogUrl: string }
  | {
      ok: false;
      reason: 'api-available' | 'hostname' | 'sessions-url' | 'security-log-url';
    };

export function validateGithubSessionsLinks(
  payload: GithubSessionsHandoffPayload,
): GithubSessionsLinks {
  if (payload.apiAvailable !== false) return { ok: false, reason: 'api-available' };
  let hostname: string;
  try {
    // Empty/hostless must not fall back to github.com here either:
    // normalizeGithubHostname('') means dotcom for connect input,
    // but a handoff payload without a host is malformed.
    if (!payload.hostname?.trim()) return { ok: false, reason: 'hostname' };
    hostname = normalizeGithubHostname(payload.hostname);
  } catch (error) {
    ignoreCaughtError(
      'validate github sessions hostname',
      error,
      'an unparseable hostname is the hostname validation failure returned to the caller',
    );
    return { ok: false, reason: 'hostname' };
  }
  const sessionsUrl = githubSessionsUrl(hostname);
  if (payload.sessionsUrl !== sessionsUrl) return { ok: false, reason: 'sessions-url' };
  const securityLogUrl = githubSecurityLogUrl(hostname);
  if (payload.securityLogUrl !== securityLogUrl) {
    return { ok: false, reason: 'security-log-url' };
  }
  return { ok: true, hostname, sessionsUrl, securityLogUrl };
}
