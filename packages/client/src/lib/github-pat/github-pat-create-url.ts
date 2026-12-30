import { normalizeGithubHostname } from '../github-enterprise';

/**
 * Token-creation page on the connected host, pre-scoped to what
 * Dockflow uses (classic tokens: repo, read:org, gist, workflow,
 * read:user, user:email, project — the device-flow scope set).
 * Fail-closed: the hostname is validated first, so credentials,
 * loopback/private hosts and junk never reach the link the user is
 * sent to paste a token into.
 */
export function githubPatCreateUrl(hostname: string): string {
  const host = normalizeGithubHostname(hostname);
  const scopes = 'repo,read:org,gist,workflow,read:user,user:email,project';
  return `https://${host}/settings/tokens/new?scopes=${encodeURIComponent(scopes)}&description=Dockflow`;
}
