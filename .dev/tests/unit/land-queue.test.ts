import { describe, expect, test } from 'bun:test';
import {
  claimBatch,
  enqueueEntries,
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
