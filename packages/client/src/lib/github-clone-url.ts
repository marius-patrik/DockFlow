import { githubWebOrigin } from './github-web-origin';

/** HTTPS clone URL for owner/repo on the connected host. */
export function githubCloneUrl(hostname: string, owner: string, repo: string): string {
  return `${githubWebOrigin(hostname)}/${owner}/${repo}.git`;
}
