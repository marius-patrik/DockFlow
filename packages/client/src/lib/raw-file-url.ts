import { GITHUB_DOTCOM } from '@dockflow/lib/github-enterprise';
import { originFor } from './github-code-origin-for';
import { normalizeGithubHostname } from './normalize-github-hostname';

/** Raw-content URL for a file at a ref (GHES serves it under /raw). */
export function rawFileUrl(
  fullName: string,
  ref: string,
  path: string,
  hostname?: string | null,
): string {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  let host = GITHUB_DOTCOM;
  try {
    host = normalizeGithubHostname(hostname ?? GITHUB_DOTCOM);
  } catch {
    host = GITHUB_DOTCOM;
  }
  return host === GITHUB_DOTCOM
    ? `https://raw.githubusercontent.com/${fullName}/${encodeURIComponent(ref)}/${encodedPath}`
    : `${originFor(host)}/${fullName}/raw/${encodeURIComponent(ref)}/${encodedPath}`;
}
