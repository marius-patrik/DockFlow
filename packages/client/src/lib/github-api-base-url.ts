import { GITHUB_DOTCOM } from '@dockflow/lib/github-enterprise';
import { normalizeGithubHostname } from './normalize-github-hostname';

/**
 * REST API base for Octokit: api.github.com for dotcom,
 * https://HOST/api/v3 for GHES (GitHub's documented GHES layout).
 */
export function githubApiBaseUrl(hostname: string): string {
  const host = normalizeGithubHostname(hostname);
  return host === GITHUB_DOTCOM ? 'https://api.github.com' : `https://${host}/api/v3`;
}
