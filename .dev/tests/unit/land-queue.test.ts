import { describe, expect, test } from 'bun:test';
import { absorbContained } from '../../scripts/absorb-contained';
import { applyCiCheck } from '../../scripts/apply-ci-check';
import { daemonWatchdog } from '../../scripts/daemon-watchdog';
import { isRuleResolvedConflictPath } from '../../scripts/is-rule-resolved-conflict-path';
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
import { heldConflictFiles, requeueRuleResolvedHeld } from '../../scripts/land-queue-state';
import { selectCiRun } from '../../scripts/select-ci-run';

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

describe('land queue rule-resolved held requeue', () => {
  const heldState = () => {
    const s = enqueueEntries(state(), [
      { branch: 'agent/keyset', sha: 'k', explicit: false },
      { branch: 'agent/multi', sha: 'm', explicit: false },
      { branch: 'agent/code', sha: 'c', explicit: false },
      { branch: 'agent/legacy', sha: 'l', explicit: false },
    ]);
    const settled = settleEntries(
      s,
      [],
      [
        {
          branch: 'agent/keyset',
          reason: 'conflict forecast: Merge conflict in .agents/requirements/database.md',
        },
        {
          branch: 'agent/multi',
          reason:
            'conflict forecast: Merge conflict in .agents/requirements/database.md\nMerge conflict in packages/server/src/sheet.ts',
        },
        { branch: 'agent/code', reason: 'conflicts: packages/server/src/sheet.ts' },
      ],
      'dev-1',
    );
    // Legacy hold: settled before heldAtDevSha existed.
    return {
      ...settled,
      entries: settled.entries.map((e) =>
        e.branch === 'agent/legacy'
          ? { ...e, status: 'held' as const, reason: 'conflicts: .agents/PLAN.md' }
          : e,
      ),
    };
  };

  test('database/PLAN-only holds requeue once per dev advance, others stay held', () => {
    const s = heldState();
    expect(s.entries.find((e) => e.branch === 'agent/keyset')?.heldAtDevSha).toBe('dev-1');
    // Same dev head: no retry, no claim/hold loop.
    expect(requeueRuleResolvedHeld(s, 'dev-1', isRuleResolvedConflictPath).requeued).toEqual([
      'agent/legacy',
    ]);
    // Dev advances (mechanism landed): database-only and legacy
    // PLAN holds requeue; multi-file and code holds stay held.
    const { state: next, requeued } = requeueRuleResolvedHeld(
      s,
      'dev-2',
      isRuleResolvedConflictPath,
    );
    expect(requeued).toEqual(['agent/keyset', 'agent/legacy']);
    expect(next.entries.find((e) => e.branch === 'agent/keyset')).toMatchObject({
      status: 'queued',
    });
    expect(next.entries.find((e) => e.branch === 'agent/keyset')?.reason).toBeUndefined();
    expect(next.entries.find((e) => e.branch === 'agent/multi')?.status).toBe('held');
    expect(next.entries.find((e) => e.branch === 'agent/code')?.status).toBe('held');
    // Re-held at dev-2, the same head does not requeue it again.
    const reheld = settleEntries(
      next,
      [],
      [
        {
          branch: 'agent/keyset',
          reason: 'conflicts: .agents/requirements/database.md',
        },
      ],
      'dev-2',
    );
    expect(requeueRuleResolvedHeld(reheld, 'dev-2', isRuleResolvedConflictPath).requeued).toEqual(
      [],
    );
    expect(requeueRuleResolvedHeld(reheld, 'dev-3', isRuleResolvedConflictPath).requeued).toEqual([
      'agent/keyset',
    ]);
  });

  test('held reasons parse every conflict file in both daemon shapes', () => {
    expect(heldConflictFiles('conflicts: a.md, b.ts')).toEqual(['a.md', 'b.ts']);
    expect(
      heldConflictFiles('conflict forecast: Merge conflict in a.md\nMerge conflict in b.ts'),
    ).toEqual(['a.md', 'b.ts']);
    expect(heldConflictFiles('batch preflight failed: lint')).toEqual([]);
    expect(heldConflictFiles(undefined)).toEqual([]);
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

describe('land queue ancestor absorption', () => {
  const ancestry = new Map([
    ['agent/base', ['agent/stack']],
    ['agent/mid', ['agent/stack']],
  ]);

  test('enqueue absorbs a queued ancestor into its queued descendant', () => {
    let s = enqueueEntries(state(), [{ branch: 'agent/base', sha: 'a', explicit: true }]);
    s = enqueueEntries(
      s,
      [{ branch: 'agent/stack', sha: 'c', explicit: false }],
      '2026-12-30T08:00:00.000Z',
      ancestry,
    );
    expect(s.entries.map((e) => e.branch)).toEqual(['agent/stack']);
    // The ancestor's explicit flag transfers to the descendant.
    expect(s.entries[0]?.explicit).toBe(true);
    expect(claimBatch(s, 'c1', 1, 12).claimed.map((e) => e.branch)).toEqual(['agent/stack']);
  });

  test('claimBatch filters contained tips and keeps the whole stack landing once', () => {
    const s = enqueueEntries(state(), [
      { branch: 'agent/base', sha: 'a', explicit: false },
      { branch: 'agent/mid', sha: 'b', explicit: false },
      { branch: 'agent/stack', sha: 'c', explicit: false },
      { branch: 'agent/other', sha: 'd', explicit: false },
    ]);
    const { state: claimed, claimed: batch } = claimBatch(
      s,
      'c1',
      1,
      12,
      '2026-12-30T08:00:00.000Z',
      ancestry,
    );
    expect(batch.map((e) => e.branch)).toEqual(['agent/other', 'agent/stack']);
    expect(claimed.entries.map((e) => e.branch).sort()).toEqual(['agent/other', 'agent/stack']);
  });

  test('a contained fix tip makes its descendant claim while dev is red', () => {
    const s = {
      ...enqueueEntries(state(), [
        { branch: 'agent/fix-ci', sha: 'a', explicit: false },
        { branch: 'agent/feature', sha: 'c', explicit: false },
      ]),
      ciRedSha: 'deadbeef',
    };
    const map = new Map([['agent/fix-ci', ['agent/feature']]]);
    const { claimed } = claimBatch(s, 'c1', 1, 12, '2026-12-30T08:00:00.000Z', map);
    expect(claimed.map((e) => e.branch)).toEqual(['agent/feature']);
    expect(claimed[0]?.containsFix).toBe(true);
  });

  test('held descendant never absorbs, claimed ancestor stays in flight', () => {
    let s = enqueueEntries(state(), [
      { branch: 'agent/base', sha: 'a', explicit: false },
      { branch: 'agent/stack', sha: 'c', explicit: false },
    ]);
    s = settleEntries(s, [], [{ branch: 'agent/stack', reason: 'conflicts: x.ts' }], undefined);
    const heldDescendant = absorbContained(s, ancestry);
    expect(heldDescendant.absorbed).toEqual([]);
    expect(heldDescendant.state.entries.map((e) => e.branch)).toEqual([
      'agent/base',
      'agent/stack',
    ]);
    const { state: claimed } = claimBatch(
      enqueueEntries(state(), [{ branch: 'agent/base', sha: 'a', explicit: false }]),
      'c1',
      1,
      12,
    );
    const withDescendant = enqueueEntries(claimed, [
      { branch: 'agent/stack', sha: 'c', explicit: false },
    ]);
    expect(absorbContained(withDescendant, ancestry).state.entries).toHaveLength(2);
  });

  test('same-SHA branches keep exactly one survivor, the earliest queued', () => {
    const s = enqueueEntries(
      enqueueEntries(
        state(),
        [{ branch: 'agent/first', sha: 'same', explicit: false }],
        '2026-12-30T08:00:00.000Z',
      ),
      [{ branch: 'agent/second', sha: 'same', explicit: true }],
      '2026-12-30T08:01:00.000Z',
    );
    const map = new Map([
      ['agent/first', ['agent/second']],
      ['agent/second', ['agent/first']],
    ]);
    const { state: absorbedState, absorbed } = absorbContained(s, map);
    expect(absorbed).toEqual([{ branch: 'agent/second', into: 'agent/first' }]);
    expect(absorbedState.entries.map((e) => e.branch)).toEqual(['agent/first']);
    expect(absorbedState.entries[0]?.explicit).toBe(true);
  });
});

describe('land queue daemon watchdog', () => {
  const now = Date.parse('2026-12-30T08:00:00.000Z');
  test('healthy, dead, stale and absent daemons decide exactly', () => {
    expect(daemonWatchdog(null, now)).toBe('absent');
    expect(
      daemonWatchdog({ pid: 1, alive: true, heartbeatAt: '2026-12-30T07:59:50.000Z' }, now),
    ).toBe('healthy');
    expect(
      daemonWatchdog({ pid: 1, alive: false, heartbeatAt: '2026-12-30T07:59:50.000Z' }, now),
    ).toBe('dead');
    expect(
      daemonWatchdog({ pid: 1, alive: true, heartbeatAt: '2026-12-30T07:55:00.000Z' }, now),
    ).toBe('stale-heartbeat');
    expect(daemonWatchdog({ pid: 1, alive: true }, now)).toBe('stale-heartbeat');
  });

  test('the stale bound is at least four heartbeat intervals', () => {
    const info = {
      pid: 1,
      alive: true,
      heartbeatAt: '2026-12-30T07:57:00.000Z',
      intervalMs: 60_000,
    };
    expect(daemonWatchdog(info, now)).toBe('healthy');
    expect(daemonWatchdog({ ...info, heartbeatAt: '2026-12-30T07:55:00.000Z' }, now)).toBe(
      'stale-heartbeat',
    );
  });
});

describe('land queue ciRed stale semantics', () => {
  const red = () => ({ ...state(), ciRedSha: 'redhead' });
  const t0 = '2026-12-30T08:00:00.000Z';
  const cancelled = {
    kind: 'run' as const,
    run: { status: 'completed', conclusion: 'cancelled', jobs: [] },
  };

  test('cancelled run on the red head keeps the pause, grace never clears it', () => {
    const first = applyCiCheck(red(), 'redhead', cancelled, t0, 600_000);
    expect(first.verdict).toBe('inconclusive');
    expect(first.state.ciRedSha).toBe('redhead');
    const later = applyCiCheck(
      first.state,
      'redhead',
      cancelled,
      '2026-12-30T09:00:00.000Z',
      600_000,
    );
    expect(later.verdict).toBe('inconclusive');
    expect(later.state.ciRedSha).toBe('redhead');
  });

  test('superseded red clears after the new head stays inconclusive past grace', () => {
    const first = applyCiCheck(red(), 'fixhead', { kind: 'no-run' }, t0, 600_000);
    expect(first.verdict).toBe('inconclusive');
    expect(first.state.ciRedSha).toBe('redhead');
    expect(first.state.ciInconclusiveSince).toBe(t0);
    const within = applyCiCheck(
      first.state,
      'fixhead',
      cancelled,
      '2026-12-30T08:05:00.000Z',
      600_000,
    );
    expect(within.verdict).toBe('inconclusive');
    expect(within.state.ciRedSha).toBe('redhead');
    const after = applyCiCheck(
      within.state,
      'fixhead',
      cancelled,
      '2026-12-30T08:10:00.000Z',
      600_000,
    );
    expect(after.verdict).toBe('superseded');
    expect(after.state.ciRedSha).toBeUndefined();
    expect(after.state.ciInconclusiveSha).toBeUndefined();
  });

  test('a pending run on the new head resets inconclusive grace, pause stands', () => {
    const first = applyCiCheck(red(), 'fixhead', { kind: 'no-run' }, t0, 600_000);
    const pending = applyCiCheck(
      first.state,
      'fixhead',
      { kind: 'run', run: { status: 'in_progress', conclusion: null, jobs: [] } },
      '2026-12-30T08:09:00.000Z',
      600_000,
    );
    expect(pending.verdict).toBe('pending');
    expect(pending.state.ciRedSha).toBe('redhead');
    expect(pending.state.ciInconclusiveSha).toBeUndefined();
  });

  test('gh query failure clears nothing and starts no grace', () => {
    const result = applyCiCheck(red(), 'fixhead', { kind: 'query-failed' }, t0, 600_000);
    expect(result.verdict).toBe('query-failed');
    expect(result.state).toEqual(red());
    const noRun = applyCiCheck(
      result.state,
      'fixhead',
      { kind: 'no-run' },
      '2026-12-30T08:09:00.000Z',
      600_000,
    );
    expect(noRun.state.ciInconclusiveSince).toBe('2026-12-30T08:09:00.000Z');
    expect(noRun.state.ciRedSha).toBe('redhead');
  });

  test('green on the new head clears immediately; failed job in cancelled run is red', () => {
    const green = applyCiCheck(
      red(),
      'fixhead',
      { kind: 'run', run: { status: 'completed', conclusion: 'success', jobs: [] } },
      t0,
    );
    expect(green.verdict).toBe('green');
    expect(green.state.ciRedSha).toBeUndefined();
    const failedInCancelled = applyCiCheck(
      state(),
      'devhead',
      {
        kind: 'run',
        run: {
          status: 'completed',
          conclusion: 'cancelled',
          jobs: [{ name: 'Typecheck', status: 'completed', conclusion: 'failure' }],
        },
      },
      t0,
    );
    expect(failedInCancelled.verdict).toBe('red');
    expect(failedInCancelled.state.ciRedSha).toBe('devhead');
  });

  test('run selection: success proves green, otherwise newest CI run decides', () => {
    const runs = [
      { workflowName: 'CI', status: 'completed', conclusion: 'cancelled', databaseId: 3 },
      { workflowName: 'Other', status: 'completed', conclusion: 'success', databaseId: 2 },
      { workflowName: 'CI', status: 'completed', conclusion: 'success', databaseId: 1 },
    ];
    expect(selectCiRun(runs)?.databaseId).toBe(1);
    expect(selectCiRun(runs.slice(0, 2))?.databaseId).toBe(3);
    expect(selectCiRun([runs[1] as (typeof runs)[number]])).toBeUndefined();
  });
});
