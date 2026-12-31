import { describe, expect, test } from 'bun:test';
import type { BranchInfo } from '../../scripts/branch-hygiene-classify';
import { classifyBranches } from '../../scripts/classify-branches';
import { syncExclusions } from '../../scripts/sync-exclusions';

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

  test('ancestor of a tip deletable, tip awaits land queue', () => {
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
});

describe('branch-hygiene prevention', () => {
  test('admission parallel: pile never blocks, load/CI cap, refill immediate', async () => {
    const { admissionDecision } = await import('../../scripts/admission-decision');
    const { refillDecision } = await import('../../scripts/refill-decision');
    const { staleTips } = await import('../../scripts/stale-tips');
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
    expect(admissionDecision(base).batch).toBe('land-queue');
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
  const { deleteRemoteArgs } = await import('../../scripts/branch-hygiene');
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
