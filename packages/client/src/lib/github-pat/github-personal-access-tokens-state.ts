import { githubWebOrigin, normalizeGithubHostname } from '../github-enterprise';
import { githubPatCreateUrl } from './github-pat-create-url';

/**
 * Personal access tokens parity (PLAN row 57,
 * .agents/notes/requirements/github.md §1): GitHub exposes no
 * user-token API to list, create or revoke a user's PATs — neither
 * REST nor GraphQL offers it for classic or fine-grained tokens, on
 * github.com or GHES. This is the honest refusal state instead of a
 * faked list: management stays on the connected host's own settings
 * pages, and the state carries no token material. Fail-closed: an
 * unvalidatable hostname throws rather than producing links to an
 * arbitrary host.
 */
export interface GithubPersonalAccessTokensState {
  apiAvailable: false;
  canList: false;
  canCreate: false;
  canRevoke: false;
  reason: 'no-user-token-api';
  hostname: string;
  classicTokensUrl: string;
  fineGrainedTokensUrl: string;
  createClassicTokenUrl: string;
}

export function githubPersonalAccessTokensState(
  hostname: string,
): GithubPersonalAccessTokensState {
  const host = normalizeGithubHostname(hostname);
  const origin = githubWebOrigin(host);
  return {
    apiAvailable: false,
    canList: false,
    canCreate: false,
    canRevoke: false,
    reason: 'no-user-token-api',
    hostname: host,
    classicTokensUrl: `${origin}/settings/tokens`,
    fineGrainedTokensUrl: `${origin}/settings/personal-access-tokens`,
    createClassicTokenUrl: githubPatCreateUrl(host),
  };
}
