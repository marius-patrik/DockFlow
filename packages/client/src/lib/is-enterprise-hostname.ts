import { GITHUB_DOTCOM } from './github-enterprise';
import { normalizeGithubHostname } from './normalize-github-hostname';

export function isEnterpriseHostname(hostname: string): boolean {
  return normalizeGithubHostname(hostname) !== GITHUB_DOTCOM;
}
