import { describe, expect, test } from 'bun:test';
import { evaluateDbAlerts } from '../../../packages/server/src/database/evaluate-db-alerts';
import { enqueueJob } from '../../../packages/server/src/jobs/enqueue-job';
import { jobBackoffMs } from '../../../packages/server/src/jobs/fail-job';
import type { JobsDb } from '../../../packages/server/src/jobs/job-types';

/**
 * Background job queue (database.md §1/§19/§21/§23, PLAN rows
 * 7/8/16): pure halves — retry backoff shape, fail-closed enqueue
 * validation before any insert, and the queue-depth alerts.
 * Claim/dedupe/settle semantics run against real PostgreSQL in
 * `.dev/scripts/db-wiring-smoke.ts`.
 */
const untouchableDb = new Proxy(
  {},
  {
    get() {
      throw new Error('validation must throw before touching the database');
    },
  },
) as JobsDb;

describe('job queue', () => {
  test('backoff doubles per attempt and caps at five minutes', () => {
    expect(jobBackoffMs(1)).toBe(1_000);
    expect(jobBackoffMs(2)).toBe(2_000);
    expect(jobBackoffMs(3)).toBe(4_000);
    expect(jobBackoffMs(20)).toBe(300_000);
  });

  test('enqueue refuses empty kind, overlong dedupe key and non-object payload', async () => {
    await expect(enqueueJob(untouchableDb, { kind: '  ' })).rejects.toThrow('1-128');
    await expect(
      enqueueJob(untouchableDb, { kind: 'gc', dedupeKey: 'x'.repeat(256) }),
    ).rejects.toThrow('255');
    await expect(enqueueJob(untouchableDb, { kind: 'gc', payload: [] as never })).rejects.toThrow(
      'plain object',
    );
  });

  test('stale due jobs and dead letters alert; a healthy queue stays quiet', () => {
    const base = {
      connections: 1,
      maxConnections: 100,
      poolWaiting: 0,
      longTransactions: 0,
      lockWaits: 0,
      outboxOldestPendingSeconds: null,
      deadTupleRatio: 0,
      cacheHitRatio: 0.99,
      pgStatStatements: true,
    };
    expect(evaluateDbAlerts({ ...base, jobsOldestDueSeconds: 60, jobsDeadLettered: 0 })).toEqual(
      [],
    );
    const alerts = evaluateDbAlerts({ ...base, jobsOldestDueSeconds: 3600, jobsDeadLettered: 2 });
    expect(alerts).toContain(
      'oldest due job pending longer than 5m (no worker claiming its kind?)',
    );
    expect(alerts).toContain('jobs dead-lettered (see jobs.last_error)');
  });
});
