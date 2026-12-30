import { GITHUB_DOTCOM } from '@dockflow/lib/github-enterprise';
import { normalizeGithubHostname } from './normalize-github-hostname';

/** GraphQL endpoint (Octokit derives it from baseUrl; kept for docs/tests). */
export function githubGraphqlUrl(hostname: string): string {
  const host = normalizeGithubHostname(hostname);
  return host === GITHUB_DOTCOM ? 'https://api.github.com/graphql' : `https://${host}/api/graphql`;
}
