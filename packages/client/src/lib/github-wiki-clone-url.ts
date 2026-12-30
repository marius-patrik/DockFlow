import { githubWebOrigin } from './github-web-origin';

/** Wiki clone URL (<repo>.wiki.git) on the connected host. */
export function githubWikiCloneUrl(hostname: string, owner: string, repo: string): string {
  return `${githubWebOrigin(hostname)}/${owner}/${repo}.wiki.git`;
}
