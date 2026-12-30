import { describe, expect, test } from 'bun:test';
import sharp from 'sharp';
import { evaluateDbAlerts } from '../../../packages/server/src/database/evaluate-db-alerts';
import { builtInJobHandlers } from '../../../packages/server/src/jobs/built-in-job-handlers';
import { enqueueJob } from '../../../packages/server/src/jobs/enqueue-job';
import { jobBackoffMs } from '../../../packages/server/src/jobs/fail-job';
import { imageThumbnailProducer } from '../../../packages/server/src/jobs/image-thumbnail-producer';
import type {
  ClaimedJob,
  JobHandler,
  JobsDb,
  JobsStore,
} from '../../../packages/server/src/jobs/job-types';
import { createMediaDerivativeHandler } from '../../../packages/server/src/jobs/media-derivative-handler';
import { resolveJobWorkerConfig } from '../../../packages/server/src/jobs/resolve-job-worker-config';
import { runJobsOnce } from '../../../packages/server/src/jobs/run-jobs-once';
import { validateJobHandlers } from '../../../packages/server/src/jobs/validate-job-handlers';
import { workspaceErasureHandler } from '../../../packages/server/src/jobs/workspace-erasure-handler';
import { workspaceExportHandler } from '../../../packages/server/src/jobs/workspace-export-handler';

/**
 * Background job queue (database.md §1/§19/§21/§23, PLAN rows
 * 7/8/16): pure halves — retry backoff shape, fail-closed enqueue
 * validation before any insert, the queue-depth alerts, handler
 * registration, worker config, the worker loop against a fake
 * store, handler payload validation, and the thumbnail recipe.
 * Claim/dedupe/settle and handler execution against real
 * PostgreSQL run in `.dev/scripts/db-wiring-smoke.ts`.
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

function claimedJob(overrides: Partial<ClaimedJob> = {}): ClaimedJob {
  return {
    id: 1,
    workspaceId: null,
    userId: 'user-1',
    kind: 'test.kind',
    payload: {},
    priority: 0,
    attempts: 1,
    maxAttempts: 5,
    dedupeKey: null,
    requestId: null,
    runAt: new Date(0),
    createdAt: new Date(0),
    ...overrides,
  };
}

const untouchableContext = {
  db: untouchableDb,
  blobStore: new Proxy(
    {},
    {
      get() {
        throw new Error('validation must throw before touching the blob store');
      },
    },
  ) as never,
};

describe('jobs worker', () => {
  test('built-in handlers register export, erasure and derivatives exactly once', () => {
    expect(builtInJobHandlers.map((handler) => handler.kind).sort()).toEqual([
      'media.derivative',
      'workspace.erase',
      'workspace.export',
    ]);
    expect(() => validateJobHandlers([workspaceExportHandler, workspaceExportHandler])).toThrow(
      'duplicate handler',
    );
    expect(() => validateJobHandlers([{ kind: ' ', handle: async () => {} }])).toThrow(
      'must not be empty',
    );
  });

  test('worker config defaults, env overrides, disable switch and loud invalid values', () => {
    expect(resolveJobWorkerConfig({})).toEqual({ batchSize: 10, leaseMs: 300_000, pollMs: 5_000 });
    expect(resolveJobWorkerConfig({ DOCKFLOW_JOBS_POLL_MS: '0' })).toBeNull();
    expect(
      resolveJobWorkerConfig({ DOCKFLOW_JOBS_BATCH_SIZE: '3', DOCKFLOW_JOBS_LEASE_MS: '9000' }),
    ).toEqual({ batchSize: 3, leaseMs: 9_000, pollMs: 5_000 });
    expect(() => resolveJobWorkerConfig({ DOCKFLOW_JOBS_POLL_MS: 'soon' })).toThrow(
      'must be a non-negative integer',
    );
    expect(() => resolveJobWorkerConfig({ DOCKFLOW_JOBS_BATCH_SIZE: '0' })).toThrow(
      'batchSize must be at least 1',
    );
  });

  test('worker loop completes, retries, dead-letters and counts fenced settles', async () => {
    const jobs = [
      claimedJob({ id: 1, kind: 'ok' }),
      claimedJob({ id: 2, kind: 'flaky' }),
      claimedJob({ id: 3, kind: 'poison', attempts: 5 }),
      claimedJob({ id: 4, kind: 'stolen' }),
    ];
    const store: JobsStore = {
      claim: async ({ kinds }) => {
        expect([...kinds].sort()).toEqual(['flaky', 'ok', 'poison', 'stolen']);
        return jobs;
      },
      complete: async ({ jobId }) => jobId !== 4,
      fail: async ({ jobId }) => (jobId === 3 ? 'dead_letter' : 'pending'),
    };
    const handler = (kind: string, failWith?: string): JobHandler => ({
      kind,
      handle: async () => {
        if (failWith) throw new Error(failWith);
      },
    });
    const result = await runJobsOnce(
      store,
      [
        handler('ok'),
        handler('flaky', 'transient'),
        handler('poison', 'always'),
        handler('stolen'),
      ],
      { workerId: 'test-worker', context: untouchableContext },
    );
    expect(result).toEqual({ claimed: 4, completed: 1, retried: 1, deadLettered: 1, fenced: 1 });
  });

  test('handlers refuse malformed payloads before touching db or blob store', async () => {
    await expect(
      workspaceExportHandler.handle(claimedJob({ payload: {} }), untouchableContext),
    ).rejects.toThrow('payload.workspaceId must be a uuid');
    await expect(
      workspaceExportHandler.handle(
        claimedJob({
          userId: null,
          payload: { workspaceId: '00000000-0000-7000-8000-000000000001' },
        }),
        untouchableContext,
      ),
    ).rejects.toThrow('no requesting user');
    await expect(
      workspaceErasureHandler.handle(
        claimedJob({ payload: { workspaceId: 'not-a-uuid' } }),
        untouchableContext,
      ),
    ).rejects.toThrow('payload.workspaceId must be a uuid');
    const derivative = createMediaDerivativeHandler([imageThumbnailProducer]);
    await expect(
      derivative.handle(
        claimedJob({
          payload: {
            nodeId: '00000000-0000-7000-8000-000000000002',
            workspaceId: '00000000-0000-7000-8000-000000000001',
            sourceSha: 'xyz',
            derivativeKind: 'thumbnail',
          },
        }),
        untouchableContext,
      ),
    ).rejects.toThrow('payload.sourceSha must be sha256 hex');
    expect(() =>
      createMediaDerivativeHandler([imageThumbnailProducer, imageThumbnailProducer]),
    ).toThrow('duplicate producer');
  });

  test('thumbnail recipe v1 produces a bounded webp and refuses unknown recipes', async () => {
    const png = await sharp({
      create: { width: 1024, height: 256, channels: 3, background: { r: 20, g: 40, b: 60 } },
    })
      .png()
      .toBuffer();
    const produced = await imageThumbnailProducer.produce({
      sourceBytes: new Uint8Array(png),
      sourceSha: 'a'.repeat(64),
      recipeVersion: 1,
    });
    expect(produced.contentType).toBe('image/webp');
    expect(produced.metadata).toEqual({ width: 512, height: 128, format: 'webp' });
    const meta = await sharp(Buffer.from(produced.bytes)).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(512);
    await expect(
      imageThumbnailProducer.produce({
        sourceBytes: new Uint8Array(png),
        sourceSha: 'a'.repeat(64),
        recipeVersion: 2,
      }),
    ).rejects.toThrow('recipe v2 is not implemented');
  });
});
