import { describe, expect, test } from 'bun:test';
import {
  applyCiObservation,
  claimBatch,
  enqueueEntries,
  isEmptyPreCreated,
  pruneStaleHeld,
  type QueueState,
  queuePriority,
  requeueStaleClaims,
  settleEntries,
} from '../../scripts/land-queue';

const state = (entries: QueueState['entries'] = []): QueueState => ({
  entries,
  updatedAt: '2026-12-29T20:00:00.000Z',
});

describe('land queue claims', () => {
  test('enqueue dedupes by branch and requeues a held branch on a new SHA', () => {
    let s = enqueueEntries(state(), [{ branch: 'agent/a', sha: 'aaa', explicit: true }]);
    s = enqueueEntries(s, [{ branch: 'agent/a', sha: 'aaa', explicit: false }]);
    expect(s.entries).toHaveLength(1);
    s = settleEntries(s, [], [{ branch: 'agent/a', reason: 'conflicts: x.ts' }], undefined);
    expect(s.entries[0]?.status).toBe('held');
    s = enqueueEntries(s, [{ branch: 'agent/a', sha: 'aaa', explicit: true }]);
    expect(s.entries[0]?.status).toBe('held');
    s = enqueueEntries(s, [{ branch: 'agent/a', sha: 'bbb', explicit: false }]);
    expect(s.entries[0]).toMatchObject({ sha: 'bbb', status: 'queued' });
  });

  test('claim takes fix branches first and stamps the claim lock owner', () => {
    const s = enqueueEntries(state(), [
      { branch: 'agent/feature', sha: 'f', explicit: false },
      { branch: 'agent/ci-fix-zerg', sha: 'c', explicit: false },
    ]);
    const { state: claimed, claimed: batch } = claimBatch(s, 'claim-1', 4242, 12);
    expect(batch.map((e) => e.branch)).toEqual(['agent/ci-fix-zerg', 'agent/feature']);
    expect(claimed.entries.every((e) => e.status === 'claimed' && e.claimPid === 4242)).toBe(true);
    // A second claim finds nothing queued: no parallel landing.
    expect(claimBatch(claimed, 'claim-2', 5555, 12).claimed).toEqual([]);
  });

  test('red dev pauses non-fix landing until a fix branch claims', () => {
    const s = {
      ...enqueueEntries(state(), [
        { branch: 'agent/feature', sha: 'f', explicit: false },
        { branch: 'agent/fix-ci', sha: 'c', explicit: false },
      ]),
      ciRedSha: 'deadbeef',
    };
    expect(claimBatch(s, 'c1', 1, 12).claimed.map((e) => e.branch)).toEqual(['agent/fix-ci']);
    expect(queuePriority('agent/ci-fix-zerg')).toBe(0);
    expect(queuePriority('agent/feature')).toBe(1);
  });

  test('stale claims from a dead daemon requeue, live claims stay claimed', () => {
    const s = enqueueEntries(state(), [
      { branch: 'agent/a', sha: 'a', explicit: false },
      { branch: 'agent/b', sha: 'b', explicit: false },
    ]);
    const { state: claimed } = claimBatch(s, 'c1', 999, 12);
    const requeued = requeueStaleClaims(claimed, () => false);
    expect(requeued.entries.every((e) => e.status === 'queued')).toBe(true);
    const kept = requeueStaleClaims(claimed, () => true);
    expect(kept.entries.every((e) => e.status === 'claimed')).toBe(true);
  });

  test('settle records landed dev SHA and held reasons exactly', () => {
    const s = enqueueEntries(state(), [
      { branch: 'agent/a', sha: 'a', explicit: false },
      { branch: 'agent/b', sha: 'b', explicit: false },
    ]);
    const settled = settleEntries(
      s,
      ['agent/a'],
      [{ branch: 'agent/b', reason: 'preflight' }],
      'devsha',
    );
    expect(settled.entries.find((e) => e.branch === 'agent/a')).toMatchObject({
      status: 'landed',
      landedDevSha: 'devsha',
    });
    expect(settled.entries.find((e) => e.branch === 'agent/b')).toMatchObject({
      status: 'held',
      reason: 'preflight',
    });
    expect(settled.lastDevSha).toBe('devsha');
  });
});

describe('land queue early-red CI pause', () => {
  const queued = () =>
    enqueueEntries(state(), [
      { branch: 'agent/feature', sha: 'f', explicit: false },
      { branch: 'agent/fix-ci', sha: 'c', explicit: false },
    ]);

  test('a failed job pauses non-fix landing while CI is still in progress', () => {
    const result = applyCiObservation(queued(), 'devhead', {
      status: 'in_progress',
      conclusion: null,
      jobs: [
        { name: 'Typecheck', status: 'completed', conclusion: 'failure' },
        { name: 'Lint', status: 'completed', conclusion: 'success' },
        { name: 'Verify (headless)', status: 'in_progress', conclusion: null },
      ],
    });
    expect(result.verdict).toBe('red');
    expect(result.failedJobs).toEqual(['Typecheck']);
    expect(result.state.ciRedSha).toBe('devhead');
    // The pause bites at claim time: only the fix branch claims.
    expect(claimBatch(result.state, 'c1', 1, 12).claimed.map((e) => e.branch)).toEqual([
      'agent/fix-ci',
    ]);
  });

  test('a timed-out job also pauses, and a newer red head replaces the paused SHA', () => {
    const red = { ...queued(), ciRedSha: 'oldhead' };
    const result = applyCiObservation(red, 'newhead', {
      status: 'in_progress',
      conclusion: null,
      jobs: [{ name: 'Verify (build)', status: 'completed', conclusion: 'timed_out' }],
    });
    expect(result.verdict).toBe('red');
    expect(result.failedJobs).toEqual(['Verify (build)']);
    expect(result.state.ciRedSha).toBe('newhead');
  });

  test('a pending run with no failed jobs keeps an existing pause in force', () => {
    const red = { ...queued(), ciRedSha: 'oldhead' };
    const result = applyCiObservation(red, 'fixhead', {
      status: 'in_progress',
      conclusion: null,
      jobs: [
        { name: 'Typecheck', status: 'completed', conclusion: 'success' },
        { name: 'Verify (headless)', status: 'in_progress', conclusion: null },
      ],
    });
    expect(result.verdict).toBe('pending');
    expect(result.state).toBe(red);
    expect(claimBatch(result.state, 'c1', 1, 12).claimed.map((e) => e.branch)).toEqual([
      'agent/fix-ci',
    ]);
  });

  test('only a fully successful CI run unpauses non-fix landing', () => {
    const red = { ...queued(), ciRedSha: 'oldhead' };
    const result = applyCiObservation(red, 'fixhead', {
      status: 'completed',
      conclusion: 'success',
      jobs: [{ name: 'Verify', status: 'completed', conclusion: 'success' }],
    });
    expect(result.verdict).toBe('green');
    expect(result.state.ciRedSha).toBeUndefined();
    expect(claimBatch(result.state, 'c1', 1, 12).claimed.map((e) => e.branch)).toEqual([
      'agent/fix-ci',
      'agent/feature',
    ]);
  });

  test('a completed failed run pauses even when its job list is empty', () => {
    const result = applyCiObservation(queued(), 'devhead', {
      status: 'completed',
      conclusion: 'failure',
      jobs: [],
    });
    expect(result.verdict).toBe('red');
    expect(result.state.ciRedSha).toBe('devhead');
    expect(claimBatch(result.state, 'c1', 1, 12).claimed.map((e) => e.branch)).toEqual([
      'agent/fix-ci',
    ]);
  });
});

describe('land queue hygiene', () => {
  const held = (branch: string, sha: string) =>
    settleEntries(
      enqueueEntries(state(), [{ branch, sha, explicit: false }]),
      [],
      [{ branch, reason: 'conflicts: x.ts' }],
      undefined,
    );

  test('prune drops held landed/superseded entries and keeps the rest', () => {
    let s = held('agent/gone-landed', 'aaa');
    s = {
      ...s,
      entries: [
        ...s.entries,
        ...held('agent/gone-superseded', 'bbb').entries,
        ...held('agent/still-held', 'ccc').entries,
        ...enqueueEntries(state(), [{ branch: 'agent/queued', sha: 'ddd', explicit: false }])
          .entries,
      ],
    };
    const { state: prunedState, pruned } = pruneStaleHeld(
      s,
      new Map([
        ['agent/gone-landed', 'landed' as const],
        ['agent/gone-superseded', 'superseded' as const],
        // A verdict never drops a non-held entry.
        ['agent/queued', 'landed' as const],
      ]),
    );
    expect(pruned).toEqual([
      { branch: 'agent/gone-landed', verdict: 'landed' },
      { branch: 'agent/gone-superseded', verdict: 'superseded' },
    ]);
    expect(prunedState.entries.map((e) => e.branch)).toEqual(['agent/still-held', 'agent/queued']);
    expect(prunedState.entries[0]?.status).toBe('held');
  });

  test('prune with no verdicts returns the state untouched', () => {
    const s = held('agent/still-held', 'ccc');
    const result = pruneStaleHeld(s, new Map());
    expect(result.pruned).toEqual([]);
    expect(result.state).toBe(s);
  });

  test('empty pre-created slot at or behind the dev tip is kept', () => {
    const firstParentDev = new Set(['devtip', 'olderdev']);
    const base = { devSha: 'devtip', firstParentDev, queueLanded: false };
    // At the dev tip, with or without a worktree: no commits of its own.
    expect(isEmptyPreCreated({ ...base, shas: ['devtip'], hasWorktree: true })).toBe(true);
    expect(isEmptyPreCreated({ ...base, shas: ['devtip'], hasWorktree: false })).toBe(true);
    // Dev moved since pre-creation; the clean worktree still awaits its agent.
    expect(isEmptyPreCreated({ ...base, shas: ['olderdev'], hasWorktree: true })).toBe(true);
  });

  test('merged slice work cleans up: queue-landed, merge-commit tip, remote-only', () => {
    const firstParentDev = new Set(['devtip', 'olderdev']);
    const base = { devSha: 'devtip', firstParentDev };
    // The queue landed it: cleanup proceeds even at the dev tip.
    expect(
      isEmptyPreCreated({ ...base, shas: ['devtip'], hasWorktree: true, queueLanded: true }),
    ).toBe(false);
    // Slice tip merged by merge commit sits off the first-parent chain.
    expect(
      isEmptyPreCreated({ ...base, shas: ['slicetip'], hasWorktree: true, queueLanded: false }),
    ).toBe(false);
    // Remote-only branch behind dev has no slot to protect.
    expect(
      isEmptyPreCreated({ ...base, shas: ['olderdev'], hasWorktree: false, queueLanded: false }),
    ).toBe(false);
    // Local and remote tips disagree: one carries real merged work.
    expect(
      isEmptyPreCreated({
        ...base,
        shas: ['devtip', 'slicetip'],
        hasWorktree: true,
        queueLanded: false,
      }),
    ).toBe(false);
  });
});
