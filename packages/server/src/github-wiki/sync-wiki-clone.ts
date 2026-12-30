import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { githubWikiCloneUrl } from '@dockflow/plugin-forge/functions/github-enterprise';
import { runWikiGit } from './run-wiki-git';
import type { WikiClone } from './wiki-clone';
import { wikiCloneDir } from './wiki-clone-dir';

export async function syncWikiClone(
  userId: string,
  owner: string,
  repo: string,
  token: string,
  hostname: string,
): Promise<WikiClone> {
  const dir = wikiCloneDir(userId, owner, repo);
  const url = githubWikiCloneUrl(hostname, owner, repo);
  if (existsSync(path.join(dir, '.git'))) {
    await runWikiGit(['remote', 'set-url', 'origin', url], { cwd: dir });
    const fetched = await runWikiGit(['fetch', '--prune', 'origin'], { cwd: dir, token });
    if (fetched.ok) {
      const head = await runWikiGit(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], {
        cwd: dir,
      });
      const branch = head.stdout.trim().replace(/^origin\//, '') || 'master';
      await runWikiGit(['reset', '--hard', `origin/${branch}`], { cwd: dir });
      await runWikiGit(['clean', '-fd'], { cwd: dir });
      return { dir, branch, initialized: true, cloneError: null };
    }
    // Fetch failed: the wiki may have been deleted/reset upstream.
    await rm(dir, { recursive: true, force: true });
  }
  await mkdir(path.dirname(dir), { recursive: true });
  const cloned = await runWikiGit(['clone', '--', url, dir], { token });
  if (!cloned.ok) {
    await rm(dir, { recursive: true, force: true });
    const detail = cloned.stderr.trim().split('\n').slice(-2).join(' ');
    return { dir, branch: 'master', initialized: false, cloneError: detail || null };
  }
  const head = await runWikiGit(['symbolic-ref', '--short', 'HEAD'], { cwd: dir });
  return {
    dir,
    branch: head.stdout.trim() || 'master',
    initialized: true,
    cloneError: null,
  };
}
