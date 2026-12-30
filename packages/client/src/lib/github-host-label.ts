import { GITHUB_DOTCOM } from '@dockflow/lib/github-enterprise';
import { normalizeGithubHostname } from './normalize-github-hostname';

/** Human label for UI: "github.com" or "GitHub Enterprise (host)". */
export function githubHostLabel(hostname: string): string {
  const host = normalizeGithubHostname(hostname);
  return host === GITHUB_DOTCOM ? 'github.com' : `GitHub Enterprise (${host})`;
}
