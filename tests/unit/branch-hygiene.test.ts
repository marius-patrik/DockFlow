import { describe, expect, test } from 'bun:test';
import {
  type BranchInfo,
  classifyBranches,
  selectAutoMerge,
} from '../../scripts/branch-hygiene-classify';

const now = 1_000_000;
const branch = (partial: Partial<BranchInfo> & { name: string }): BranchInfo => ({
  sha: partial.name,
  committerUnix: now - 3600,
  merged: false,
  containedBy: [],
  ...partial,
});
const classify = (branches: BranchInfo[], extra: object = {}) =>
  classifyBranches({
    branches,
    openPrHeads: new Set(),
    openPrBases: new Set(),
    dirty: new Set(),
    current: 'dev',
    nowUnix: now,
    minAgeMinutes: 30,
    ...extra,
  });

describe('branch-hygiene classify', () => {
  test('merged deletable, protected and open-PR kept', () => {
    const r = classify(
      [
        branch({ name: 'dev', merged: true }),
        branch({ name: 'agent/done', merged: true }),
        branch({ name: 'agent/pr', merged: true }),
      ],
      { openPrHeads: new Set(['agent/pr']) },
    );
    expect(r.deletableMerged).toEqual(['agent/done']);
    expect(r.kept).toEqual(['agent/pr', 'dev']);
  });

  test('ancestor of a tip deletable, tip needs PR', () => {
    const r = classify([
      branch({ name: 'agent/slice1', containedBy: ['agent/slice2'] }),
      branch({ name: 'agent/slice2' }),
    ]);
    expect(r.deletableAncestor).toEqual(['agent/slice1']);
    expect(r.tips).toEqual(['agent/slice2']);
  });

  test('young ancestor and dirty ancestor are kept', () => {
    const r = classify(
      [
        branch({
          name: 'agent/young',
          committerUnix: now - 60,
          containedBy: ['agent/tip'],
        }),
        branch({ name: 'agent/dirty', containedBy: ['agent/tip'] }),
        branch({ name: 'agent/tip' }),
      ],
      { dirty: new Set(['agent/dirty']) },
    );
    expect(r.deletableAncestor).toEqual([]);
    expect(r.kept).toEqual(['agent/dirty', 'agent/young']);
  });

  test('duplicate tips keep the open-PR one', () => {
    const r = classify(
      [
        branch({ name: 'agent/a', sha: 'same', containedBy: ['agent/b'] }),
        branch({ name: 'agent/b', sha: 'same', containedBy: ['agent/a'] }),
      ],
      { openPrHeads: new Set(['agent/b']) },
    );
    expect(r.deletableAncestor).toEqual(['agent/a']);
    expect(r.kept).toEqual(['agent/b']);
  });

  test('open-PR base and diverged branches are never deleted', () => {
    const r = classify(
      [
        branch({ name: 'agent/base', containedBy: ['agent/tip'] }),
        branch({ name: 'agent/div', merged: true, diverged: true }),
        branch({ name: 'agent/tip' }),
      ],
      { openPrBases: new Set(['agent/base']) },
    );
    expect(r.deletableAncestor).toEqual([]);
    expect(r.deletableMerged).toEqual([]);
    expect(r.kept).toEqual(['agent/base', 'agent/div']);
  });

  test('auto-merge only ready dev PRs without hold', () => {
    const pr = (partial: object) => ({
      number: 1,
      baseRefName: 'dev',
      isDraft: false,
      labels: [],
      autoMergeRequest: null,
      ...partial,
    });
    expect(
      selectAutoMerge({
        prs: [
          pr({ number: 1 }),
          pr({ number: 2, isDraft: true }),
          pr({ number: 3, baseRefName: 'main' }),
          pr({ number: 4, labels: [{ name: 'hold' }] }),
          pr({ number: 5, autoMergeRequest: { enabledAt: 'x' } }),
        ],
      }),
    ).toEqual([1]);
  });
});

describe('branch-hygiene prevention', () => {
  test('WIP limit refuses new dispatch, allows integration', async () => {
    const { wipDecision, staleTips } = await import('../../scripts/branch-hygiene-classify');
    expect(wipDecision({ tips: 20, dirty: 4, limit: 24, slug: 'new-slice' }).allowed).toBe(false);
    expect(wipDecision({ tips: 20, dirty: 4, limit: 24, slug: 'land-backlog' }).allowed).toBe(true);
    expect(wipDecision({ tips: 3, dirty: 1, limit: 24, slug: 'new-slice' }).allowed).toBe(true);
    expect(
      staleTips(
        [branch({ name: 'agent/old', committerUnix: now - 48 * 3600 })],
        ['agent/old'],
        now,
      ),
    ).toEqual(['agent/old']);
  });
});

test('branch-hygiene script parses (import has no side effects)', async () => {
  await import('../../scripts/branch-hygiene');
});
