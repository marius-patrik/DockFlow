import { GITHUB_DOTCOM } from '@dockflow/lib/github-enterprise';
import type { GitHubRoute } from '@dockflow/lib/github-route';
import { normalizeGithubHostname } from './normalize-github-hostname';
import { parseGitHubUrl } from './parse-git-hub-url';

/**
 * Deep link from pasted text: the first URL for the connected host
 * (github.com / gist.github.com, or the account's GHES hostname) anywhere
 * in the text routes in-app; anything else is not a deep link.
 */
export function extractGitHubRouteFromText(
  text: string,
  hostname?: string | null,
): GitHubRoute | null {
  let host = GITHUB_DOTCOM;
  try {
    host = normalizeGithubHostname(hostname ?? GITHUB_DOTCOM);
  } catch {
    host = GITHUB_DOTCOM;
  }
  const escaped = host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern =
    host === GITHUB_DOTCOM
      ? /https?:\/\/(?:www\.)?(?:gist\.)?github\.com[^\s<>"')\]]*/i
      : new RegExp(`https?://${escaped}(?=[/\\s<>"')\\]]|$)[^\\s<>"')\\]]*`, 'i');
  const match = text.match(pattern);
  if (!match) return null;
  // Trailing sentence punctuation is not part of the URL.
  return parseGitHubUrl(match[0].replace(/[.,;:!?]+$/, ''), host);
}
