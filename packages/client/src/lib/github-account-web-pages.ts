import { githubWebOrigin } from './github-enterprise';

/**
 * Web-only GitHub account access pages (PLAN 55 sessions/account
 * series; .agents/notes/requirements/github.md §1).
 *
 * Sessions and the security log already have URL builders in
 * github-enterprise.ts. These are the remaining account-access
 * surfaces GitHub exposes no user-token API for, so Dockflow must
 * link to the connected host's own page instead of faking a list
 * or a revoke action:
 *
 * - authorized OAuth apps: listing/revoking authorizations needs
 *   the OAuth app's own client credentials, not a user token;
 * - password & authentication: password, two-factor and passkey
 *   management have no API;
 * - personal access tokens: listing/revoking tokens has no API
 *   (creation is already covered by github-pat-create-url).
 *
 * GitHub App installations are deliberately absent: GitHub does
 * expose GET /user/installations, so that surface is API work,
 * not a web-only link.
 *
 * Pure — no I/O. The hostname goes through githubWebOrigin, so a
 * junk or credential-bearing host throws instead of being
 * interpolated into a URL the user is told to trust.
 */

export type GithubAccountWebPageId =
  'authorized-apps' | 'password-authentication' | 'personal-access-tokens';

export interface GithubAccountWebPage {
  id: GithubAccountWebPageId;
  /** Absolute URL on the connected host (github.com or GHES). */
  url: string;
  /** Always false: no user-token API exists for these surfaces. */
  apiAvailable: false;
}

const PAGE_PATHS: ReadonlyArray<readonly [GithubAccountWebPageId, string]> = [
  ['authorized-apps', '/settings/applications'],
  ['password-authentication', '/settings/security'],
  ['personal-access-tokens', '/settings/tokens'],
];

/** Every web-only account access page for the connected host. */
export function githubAccountWebPages(hostname: string): GithubAccountWebPage[] {
  const origin = githubWebOrigin(hostname);
  return PAGE_PATHS.map(([id, path]) => ({ id, url: `${origin}${path}`, apiAvailable: false }));
}

/**
 * One web-only account access page by id. An unknown id (stale or
 * junk persisted state) throws rather than guessing a URL.
 */
export function githubAccountWebPage(
  hostname: string,
  id: GithubAccountWebPageId,
): GithubAccountWebPage {
  const page = githubAccountWebPages(hostname).find((candidate) => candidate.id === id);
  if (!page) throw new Error(`Unknown GitHub account page "${id}".`);
  return page;
}
