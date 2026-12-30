import {
  GITHUB_DOTCOM,
  githubSecurityLogUrl,
  githubSessionsUrl,
  normalizeGithubHostname,
} from '@dockflow/lib/github-enterprise';

/**
 * Sessions / security-log handoff (PLAN row 58,
 * .agents/requirements/github.md §1).
 *
 * GitHub exposes no user-token API to list or revoke signed-in
 * sessions, or to read the account security log, so Dockflow never
 * fakes a list: it hands off to the connected host's own pages.
 * The handoff is fail-closed about which host that is — a missing
 * connection or a stored connection without a hostname is refused
 * by name instead of silently defaulting to github.com, which
 * could send a GHES user to the wrong account's sessions page.
 * Provider-linked (Better Auth OAuth) tokens are github.com-only;
 * stored device-flow connections carry their own host, validated
 * through the same hostname engine as every other GitHub URL
 * (loopback/private literals refused).
 */

export type GithubSessionsConnection =
  { kind: 'provider' } | { kind: 'stored'; hostname: string | null | undefined } | { kind: 'none' };

export interface GithubSessionsHandoff {
  /** No user-token API exists; this is a web handoff, not a list. */
  apiAvailable: false;
  listing: 'web-only';
  revoke: 'web-only';
  hostname: string;
  sessionsUrl: string;
  securityLogUrl: string;
}

export function githubSessionsHandoff(connection: GithubSessionsConnection): GithubSessionsHandoff {
  let hostname: string;
  if (connection.kind === 'provider') {
    hostname = GITHUB_DOTCOM;
  } else if (connection.kind === 'stored') {
    if (!connection.hostname?.trim()) {
      throw new Error(
        'Stored GitHub connection has no hostname; refusing to default the sessions handoff to github.com.',
      );
    }
    hostname = normalizeGithubHostname(connection.hostname);
  } else {
    throw new Error(
      'GitHub is not connected; sessions handoff refused (no connected host to link to).',
    );
  }
  return {
    apiAvailable: false,
    listing: 'web-only',
    revoke: 'web-only',
    hostname,
    sessionsUrl: githubSessionsUrl(hostname),
    securityLogUrl: githubSecurityLogUrl(hostname),
  };
}
