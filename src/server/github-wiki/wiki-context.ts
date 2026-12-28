import { githubClient, runGithub } from '../github';
import { resolveWikiToken } from './resolve-wiki-token';
import { syncWikiClone } from './sync-wiki-clone';
import type { WikiClone } from './wiki-clone';
import { wikiCloneDir } from './wiki-clone-dir';

export interface WikiContext {
  clone: WikiClone;
  enabled: boolean;
  canPush: boolean;
  token: string;
  hostname: string;
}

export async function wikiContext(
  headers: Headers,
  userId: string,
  owner: string,
  repo: string,
): Promise<WikiContext> {
  const octokit = await githubClient(headers, userId);
  const { data } = await runGithub(() => octokit.rest.repos.get({ owner, repo }));
  const { token, hostname } = await resolveWikiToken(headers, userId);
  const clone = data.has_wiki
    ? await syncWikiClone(userId, owner, repo, token, hostname)
    : {
        dir: wikiCloneDir(userId, owner, repo),
        branch: 'master',
        initialized: false,
        cloneError: null,
      };
  return {
    clone,
    enabled: Boolean(data.has_wiki),
    canPush: Boolean(data.permissions?.push),
    token,
    hostname,
  };
}
