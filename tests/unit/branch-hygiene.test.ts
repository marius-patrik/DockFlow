import { describe, expect, test } from 'bun:test';
import {
  type BranchInfo,
  classifyBranches,
  mergeableTier,
  planAutoMerge,
  selectAutoMerge,
  syncExclusions,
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
  test('sync excludes deletable merged/ancestor branches, tips sync', () => {
    const r = classify([
      branch({ name: 'agent/done', merged: true }),
      branch({ name: 'agent/slice1', containedBy: ['agent/slice2'] }),
      branch({ name: 'agent/slice2' }),
    ]);
    const excluded = syncExclusions(r);
    expect([...excluded].sort()).toEqual(['agent/done', 'agent/slice1']);
    expect(r.tips).toEqual(['agent/slice2']);
    expect(excluded.has('agent/slice2')).toBe(false);
  });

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

  test('stack-merged PR head deletable now, fresh dev-tip branch kept', () => {
    const r = classify(
      [
        // Merged into its stack parent, not dev: not merged, young.
        branch({ name: 'agent/stack-child', committerUnix: now - 60 }),
        // Fresh agent branch at the dev tip: ancestor of dev, young.
        branch({ name: 'agent/fresh', merged: true, committerUnix: now - 60 }),
        branch({ name: 'agent/parent' }),
      ],
      { mergedPrHeads: new Set(['agent/stack-child']) },
    );
    expect(r.deletableMerged).toEqual(['agent/stack-child']);
    expect(r.kept).toEqual(['agent/fresh']);
    expect(r.tips).toEqual(['agent/parent']);
    expect(syncExclusions(r).has('agent/stack-child')).toBe(true);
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

  test('auto-merge capped: batch PRs + oldest ready dev PR only', () => {
    const pr = (partial: object) => ({
      number: 1,
      headRefName: 'agent/slice',
      baseRefName: 'dev',
      isDraft: false,
      labels: [],
      autoMergeRequest: null,
      ...partial,
    });
    // Eligibility: draft/main/hold/already-armed never selected;
    // of the eligible regular PRs only the oldest is armed.
    expect(
      selectAutoMerge({
        prs: [
          pr({ number: 9 }),
          pr({ number: 1 }),
          pr({ number: 2, isDraft: true }),
          pr({ number: 3, baseRefName: 'main' }),
          pr({ number: 4, labels: [{ name: 'hold' }] }),
          pr({ number: 5, autoMergeRequest: { enabledAt: 'x' } }),
          pr({ number: 6, labels: [{ name: 'no-auto-merge' }] }),
        ],
      }),
    ).toEqual([1]);
    // land-all batch PRs are always armed (its safety net), on top
    // of the single oldest regular PR; ineligible batches are not.
    expect(
      selectAutoMerge({
        prs: [
          pr({ number: 20 }),
          pr({ number: 21 }),
          pr({ number: 30, headRefName: 'agent/land-batch-202612281600-1' }),
          pr({ number: 31, headRefName: 'agent/land-batch-202612281600-2' }),
          pr({ number: 32, headRefName: 'agent/land-batch-x', isDraft: true }),
          pr({ number: 33, headRefName: 'agent/land-batch-y', labels: [{ name: 'hold' }] }),
        ],
      }),
    ).toEqual([20, 30, 31]);
    expect(selectAutoMerge({ prs: [] })).toEqual([]);
  });
  test('keeper is oldest landable, excess armed PRs are disarmed', () => {
    const pr = (partial: object) => ({
      number: 1,
      headRefName: 'agent/slice',
      baseRefName: 'dev',
      isDraft: false,
      labels: [],
      autoMergeRequest: null,
      ...partial,
    });
    const armed = { autoMergeRequest: { enabledAt: 'x' } };
    // Oldest PRs are BEHIND/DIRTY (unlandable as-is): the keeper is
    // the oldest CLEAN one; every other armed regular PR disarms,
    // armed batch PRs and non-dev PRs are left alone.
    expect(
      planAutoMerge({
        prs: [
          pr({ number: 1, mergeStateStatus: 'BEHIND', ...armed }),
          pr({ number: 2, mergeStateStatus: 'DIRTY', ...armed }),
          pr({ number: 3, mergeStateStatus: 'BLOCKED', ...armed }),
          pr({ number: 4, mergeStateStatus: 'CLEAN' }),
          pr({ number: 5, mergeStateStatus: 'CLEAN', ...armed }),
          pr({
            number: 6,
            headRefName: 'agent/land-batch-x',
            mergeStateStatus: 'BEHIND',
            ...armed,
          }),
          pr({ number: 7, baseRefName: 'main', mergeStateStatus: 'CLEAN', ...armed }),
          pr({ number: 8, mergeStateStatus: 'CLEAN', labels: [{ name: 'hold' }], ...armed }),
        ],
      }),
    ).toEqual({ arm: [4], disarm: [1, 2, 3, 5, 8] });
    // Nothing landable: arm nothing, disarm the whole excess pile.
    expect(
      planAutoMerge({
        prs: [
          pr({ number: 1, mergeStateStatus: 'BEHIND', ...armed }),
          pr({ number: 2, mergeStateStatus: 'DIRTY' }),
        ],
      }),
    ).toEqual({ arm: [], disarm: [1] });
    // Already-armed keeper stays armed (no arm, no disarm).
    expect(
      planAutoMerge({ prs: [pr({ number: 1, mergeStateStatus: 'CLEAN', ...armed })] }),
    ).toEqual({ arm: [], disarm: [] });
    // Outside PRs are never auto-merged and disarmed if armed:
    // The owner approves any outside PR (2026-12-29).
    expect(
      planAutoMerge({
        prs: [
          pr({ number: 9, mergeStateStatus: 'CLEAN', isExternal: true }),
          pr({ number: 10, mergeStateStatus: 'CLEAN', isExternal: true, ...armed }),
        ],
      }),
    ).toEqual({ arm: [], disarm: [10] });
    expect(mergeableTier('CLEAN')).toBeLessThan(mergeableTier('BLOCKED'));
    expect(mergeableTier('BLOCKED')).toBeLessThan(mergeableTier('UNKNOWN'));
    expect(mergeableTier('BEHIND')).toBe(3);
    expect(mergeableTier('DIRTY')).toBe(3);
  });
});

describe('branch-hygiene prevention', () => {
  test('admission parallel: pile never blocks, load/CI cap, refill immediate', async () => {
    const { admissionDecision, refillDecision, staleTips } = await import(
      '../../scripts/branch-hygiene-classify'
    );
    const base = {
      slug: 'new-slice',
      loadOk: true,
      ciQueued: 0,
      ciQueueLimit: 12,
      tips: 90,
      dirty: 9,
    };
    // Pile of 99 does not block production while batches land.
    expect(admissionDecision(base).allowed).toBe(true);
    expect(admissionDecision(base).batch).toBe('next-land-batch');
    expect(admissionDecision({ ...base, loadOk: false, loadReasons: ['load1 high'] }).allowed).toBe(
      false,
    );
    expect(admissionDecision({ ...base, ciQueued: 12 }).allowed).toBe(false);
    expect(admissionDecision({ ...base, ciQueued: null }).allowed).toBe(true);
    expect(
      admissionDecision({ ...base, slug: 'land-backlog', loadOk: false, ciQueued: 99 }).allowed,
    ).toBe(true);
    expect(
      refillDecision({ freeSlots: 3, queuedTasks: 5, loadOk: true, ciQueued: 0, ciQueueLimit: 12 })
        .refill,
    ).toBe(3);
    expect(
      refillDecision({ freeSlots: 3, queuedTasks: 5, loadOk: false, ciQueued: 0, ciQueueLimit: 12 })
        .refill,
    ).toBe(0);
    expect(
      refillDecision({ freeSlots: 3, queuedTasks: 5, loadOk: true, ciQueued: 12, ciQueueLimit: 12 })
        .refill,
    ).toBe(0);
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

test('remote deletes are lease-guarded to the classified sha', async () => {
  const { deleteRemoteArgs, draftPrAlreadyExists } = await import('../../scripts/branch-hygiene');
  expect(
    draftPrAlreadyExists(
      'a pull request for branch "agent/x" into branch "dev" already exists:\nhttps://github.com/example-org/example-repo/pull/666',
    ),
  ).toBe(true);
  const remote = new Map([
    ['agent/a', { sha: 'aaa111' }],
    ['agent/b', { sha: 'bbb222' }],
  ]);
  expect(deleteRemoteArgs(['agent/a', 'agent/b'], remote)).toEqual([
    'git',
    'push',
    'origin',
    '--force-with-lease=refs/heads/agent/a:aaa111',
    ':refs/heads/agent/a',
    '--force-with-lease=refs/heads/agent/b:bbb222',
    ':refs/heads/agent/b',
  ]);
});

describe('superseded-close', () => {
  test('merged batch closes constituents at recorded head, advanced stays', async () => {
    const { parseBatchStacks, planSupersededClose } = await import(
      '../../scripts/branch-hygiene-classify'
    );
    const stacks = parseBatchStacks(
      'Parallel union pre-merge batch.\n\nStacks:\n- agent/a @ abc1234\n- agent/b\n- agent/c @ def5678\n',
    );
    expect(stacks).toEqual([
      { branch: 'agent/a', sha: 'abc1234' },
      { branch: 'agent/b', sha: undefined },
      { branch: 'agent/c', sha: 'def5678' },
    ]);
    const pr = (number: number, headRefName: string, headSha: string, labels: string[] = []) => ({
      number,
      headRefName,
      headSha,
      labels: labels.map((name) => ({ name })),
    });
    const plan = planSupersededClose({
      openPrs: [
        pr(1, 'agent/a', 'abc1234'),
        pr(2, 'agent/b', 'new9999'),
        pr(3, 'agent/c', 'advanced1'),
        pr(4, 'agent/land-batch-20261228-1', 'zzz'),
        pr(5, 'agent/held', 'abc1234', ['hold']),
        pr(6, 'agent/dirty', 'abc1234'),
        pr(7, 'agent/live', 'live111'),
      ],
      mergedBatches: [
        { number: 100, stacks },
        { number: 101, stacks: [{ branch: 'agent/held', sha: 'abc1234' }] },
        { number: 102, stacks: [{ branch: 'agent/dirty', sha: 'abc1234' }] },
      ],
      ancestorOfBase: new Set([6]),
      patchEquivalent: new Set([2, 4]),
      dirty: new Set(['agent/dirty']),
    });
    expect(plan.map((c) => c.number)).toEqual([1, 2, 4]);
    expect(plan[0]?.reason).toContain('batch #100');
  });
});
