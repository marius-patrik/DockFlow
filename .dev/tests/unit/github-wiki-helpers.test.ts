import { describe, expect, test } from 'bun:test';
import { githubWikiProcedures } from '../../../packages/server/src/github-wiki';
import { wikiCloneDir } from '../../../packages/server/src/github-wiki/wiki-clone-dir';
import { pagePathInput } from '../../../packages/server/src/github-wiki/wiki-inputs';
import { withWikiLock } from '../../../packages/server/src/github-wiki/with-wiki-lock';

describe('github wiki server helpers', () => {
  test('procedure names and order unchanged', () => {
    expect(Object.keys(githubWikiProcedures)).toEqual([
      'githubWiki',
      'githubWikiPage',
      'githubWikiHistory',
      'githubWikiSearch',
      'githubWikiSavePage',
      'githubWikiDeletePage',
    ]);
  });
  test('clone dir sanitises the user id', () => {
    expect(wikiCloneDir('a/b c', 'owner', 'repo')).toEndWith('a_b_c/owner/repo.wiki');
  });
  test('page path input bounds', () => {
    expect(pagePathInput.safeParse('Home.md').success).toBe(true);
    expect(pagePathInput.safeParse('../etc/passwd').success).toBe(false);
    expect(pagePathInput.safeParse('').success).toBe(false);
  });
  test('lock serialises per key and survives rejection', async () => {
    const order: string[] = [];
    const first = withWikiLock('k', async () => {
      await Bun.sleep(10);
      order.push('first');
      throw new Error('boom');
    }).catch(() => order.push('caught'));
    const second = withWikiLock('k', async () => {
      order.push('second');
    });
    await Promise.all([first, second]);
    expect(order).toEqual(['first', 'caught', 'second']);
  });
});
