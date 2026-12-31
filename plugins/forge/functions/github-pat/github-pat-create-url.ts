import { normalizeGithubHostname } from '../github-enterprise';
import { DOCKFLOW_PAT_SCOPES } from './dockflow-pat-scopes';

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
  const scopes = DOCKFLOW_PAT_SCOPES.join(',');
  return `https://${host}/settings/tokens/new?scopes=${encodeURIComponent(scopes)}&description=Dockflow`;
}
