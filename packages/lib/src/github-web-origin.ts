import { normalizeGithubHostname } from '@dockflow/lib/normalize-github-hostname';

/** Web origin: https://github.com or https://github.example.com[:port]. */
export function githubWebOrigin(hostname: string): string {
  return `https://${normalizeGithubHostname(hostname)}`;
}
