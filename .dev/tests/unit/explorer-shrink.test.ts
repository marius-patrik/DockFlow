import { describe, expect, test } from 'bun:test';
import {
  defaultSimplifications,
  type ExplorerCase,
  fingerprintPredicate,
  shrinkCase,
  shrinkList,
} from '../../explorer/shrink';

describe('explorer shrink: ddmin action path', () => {
  test('shrinks to the 1-minimal reproducing subsequence and proves it', async () => {
    // Bug reproduces only when open -> rename -> save all happen, in order.
    const required = ['open', 'rename', 'save'];
    const path = [
      'hover',
      'open',
      'scroll',
      'rename',
      'zoom',
      'type',
      'save',
      'hover',
      'close-menu',
    ];
    const test = (candidate: string[]) => {
      let at = 0;
      for (const action of candidate) if (action === required[at]) at++;
      return at === required.length;
    };
    const result = await shrinkList(path, test);
    expect(result.minimal).toEqual(required);
    expect(result.provenOneMinimal).toBe(true);
    expect(result.budgetExhausted).toBe(false);
    expect(result.testsRun).toBeGreaterThan(0);
    // Independent proof: removing any single remaining action breaks it.
    for (let i = 0; i < result.minimal.length; i++)
      expect(test(result.minimal.filter((_, j) => j !== i))).toBe(false);
  });

  test('non-monotonic predicate: pair needed, singles useless', async () => {
    const result = await shrinkList(
      ['a', 'x', 'b', 'y', 'c'],
      (candidate) => candidate.includes('x') && candidate.includes('y'),
    );
    expect(result.minimal).toEqual(['x', 'y']);
    expect(result.provenOneMinimal).toBe(true);
  });

  test('refuses to shrink a case that does not reproduce', async () => {
    await expect(shrinkList(['a'], () => false)).rejects.toThrow('does not reproduce');
  });

  test('budget exhaustion is reported, never claimed minimal', async () => {
    const result = await shrinkList(
      Array.from({ length: 40 }, (_, i) => `action-${i}`),
      (candidate) => candidate.includes('action-39'),
      { maxTests: 3 },
    );
    expect(result.budgetExhausted).toBe(true);
    expect(result.provenOneMinimal).toBe(false);
    expect(result.testsRun).toBeLessThanOrEqual(3);
  });

  test('candidate results are cached across ddmin and the proof pass', async () => {
    let evaluations = 0;
    const result = await shrinkList(['x', 'y', 'z'], (candidate) => {
      evaluations++;
      return candidate.includes('x') && candidate.includes('z');
    });
    expect(result.minimal).toEqual(['x', 'z']);
    expect(result.testsRun).toBe(evaluations);
    expect(result.cacheHits).toBeGreaterThan(0);
  });

  test('fingerprint predicate requires the same bug, not any bug', async () => {
    const replay = async (candidate: string[]) =>
      candidate.includes('trigger')
        ? [{ fingerprint: 'pageerror:aaaa' }]
        : candidate.includes('other')
          ? [{ fingerprint: 'console-error:bbbb' }]
          : [];
    const predicate = fingerprintPredicate(replay, 'pageerror:aaaa');
    expect(await predicate(['other'])).toBe(false);
    expect(await predicate(['trigger'])).toBe(true);
    const result = await shrinkList(['other', 'noise', 'trigger'], predicate);
    expect(result.minimal).toEqual(['trigger']);
  });
});

describe('explorer shrink: data/settings reduction hooks', () => {
  type Case = ExplorerCase<string, Record<string, unknown>, Record<string, unknown>>;

  test('shrinks actions, settings and data together to a proven 1-minimal case', async () => {
    const explorerCase: Case = {
      actions: ['open-panel', 'scroll', 'click-save', 'hover'],
      settings: { theme: 'dark', density: 'compact', 'editor.fontSize': 14, locale: 'cs' },
      data: {
        files: ['a.txt', 'b.txt', 'target.txt', 'c.txt'],
        title: 'a very long document title that can shrink',
        attempts: 9,
        owner: 'test',
      },
    };
    // Bug needs: click-save, density=compact, target.txt present, title
    // non-empty. Everything else is noise the shrinker must remove.
    const test = (candidate: Case) =>
      candidate.actions.includes('click-save') &&
      candidate.settings.density === 'compact' &&
      Array.isArray(candidate.data.files) &&
      candidate.data.files.includes('target.txt') &&
      typeof candidate.data.title === 'string' &&
      candidate.data.title.length > 0;
    const result = await shrinkCase(explorerCase, test);
    expect(result.minimal.actions).toEqual(['click-save']);
    expect(result.minimal.settings).toEqual({ density: 'compact' });
    expect(result.minimal.data.files).toEqual(['target.txt']);
    expect(result.minimal.data.title).toBe('a');
    expect(result.minimal.data).not.toHaveProperty('attempts');
    expect(result.minimal.data).not.toHaveProperty('owner');
    expect(result.provenOneMinimal).toBe(true);
    expect(result.reductions.length).toBeGreaterThan(0);
    // The minimal case still reproduces; removing anything left breaks it.
    expect(test(result.minimal)).toBe(true);
    expect(test({ ...result.minimal, actions: [] })).toBe(false);
    expect(test({ ...result.minimal, settings: {} })).toBe(false);
  });

  test('hook candidates are tried simplest-first for settings values', async () => {
    const explorerCase: Case = {
      actions: ['open'],
      settings: { 'editor.tabSize': 8, theme: 'dark' },
      data: {},
    };
    const test = (candidate: Case) =>
      typeof candidate.settings['editor.tabSize'] === 'number' &&
      (candidate.settings['editor.tabSize'] as number) > 2;
    const result = await shrinkCase(explorerCase, test, {
      hooks: {
        simplifySetting: (key) => (key === 'editor.tabSize' ? [2, 4] : []),
      },
    });
    // 2 does not reproduce, 4 does: the hook's boundary value wins and the
    // unrelated theme setting is removed.
    expect(result.minimal.settings).toEqual({ 'editor.tabSize': 4 });
  });

  test('refuses a non-reproducing case', async () => {
    await expect(shrinkCase({ actions: [], data: {}, settings: {} }, () => false)).rejects.toThrow(
      'does not reproduce',
    );
  });

  test('default simplifications go simplest-first', () => {
    expect(defaultSimplifications('hello world')[0]).toBe('');
    expect(defaultSimplifications(9)).toEqual([0, 4, 1]);
    expect(defaultSimplifications(true)).toEqual([false]);
    expect(defaultSimplifications([1, 2])).toEqual([[]]);
    expect(defaultSimplifications('')).toEqual([]);
    expect(defaultSimplifications(0)).toEqual([]);
  });
});
