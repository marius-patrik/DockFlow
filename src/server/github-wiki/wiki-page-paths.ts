import { runWikiGit } from './run-wiki-git';
import type { WikiClone } from './wiki-clone';
import { MAX_PAGES } from './wiki-constants';

export async function wikiPagePaths(clone: WikiClone): Promise<string[]> {
  const listed = await runWikiGit(['ls-files'], { cwd: clone.dir });
  return listed.stdout.split('\n').filter(Boolean).slice(0, MAX_PAGES);
}
