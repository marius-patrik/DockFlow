import { GITHUB_DOTCOM } from '@dockflow/lib/github-enterprise';
import { normalizeGithubHostname } from './normalize-github-hostname';

/** Connected host, normalised; junk input falls back to github.com. */
export function connectedHost(hostname?: string | null): string {
  try {
    return normalizeGithubHostname(hostname ?? GITHUB_DOTCOM);
  } catch {
    return GITHUB_DOTCOM;
  }
}
