import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { evaluateDbAlerts } from '../../../packages/server/src/database/evaluate-db-alerts';
import { accountErasureHandler } from '../../../packages/server/src/jobs/account-erasure-handler';
import { audioWaveformProducer } from '../../../packages/server/src/jobs/audio-waveform-producer';
import { builtInJobHandlers } from '../../../packages/server/src/jobs/built-in-job-handlers';
import { derivativeKindsForUpload } from '../../../packages/server/src/jobs/derivative-plan';
import { enqueueJob } from '../../../packages/server/src/jobs/enqueue-job';
import { jobBackoffMs } from '../../../packages/server/src/jobs/fail-job';
import { hlsProducer } from '../../../packages/server/src/jobs/hls-producer';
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
import { videoProxyProducer } from '../../../packages/server/src/jobs/video-proxy-producer';
import { workspaceErasureHandler } from '../../../packages/server/src/jobs/workspace-erasure-handler';
import { workspaceExportHandler } from '../../../packages/server/src/jobs/workspace-export-handler';

/**
 * Background job queue (database.md §1/§19/§21/§23, PLAN rows
 * 7/8/16): pure halves — retry backoff shape, fail-closed enqueue
 * validation before any insert, the queue-depth alerts, handler
 * registration, worker config, the worker loop against a fake
 * store, handler payload validation, the upload derivative plan,
 * and the thumbnail/waveform/proxy recipes.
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
  test('built-in handlers register export, erasures and derivatives exactly once', () => {
    expect(builtInJobHandlers.map((handler) => handler.kind).sort()).toEqual([
      'account.erase',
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
    await expect(
      accountErasureHandler.handle(claimedJob({ payload: {} }), untouchableContext),
    ).rejects.toThrow('payload.userId must be a non-empty string');
    await expect(
      accountErasureHandler.handle(
        claimedJob({ userId: 'someone-else', payload: { userId: 'user-1' } }),
        untouchableContext,
      ),
    ).rejects.toThrow('does not match the requesting user');
    await expect(
      accountErasureHandler.handle(
        claimedJob({
          payload: { userId: 'user-1', transfers: [{ workspaceId: 'nope', toUserId: 'user-2' }] },
        }),
        untouchableContext,
      ),
    ).rejects.toThrow('payload.transfers[0] must carry a workspace uuid');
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

/** One second of 440 Hz sine as a 16-bit mono WAV, built in-test. */
function sineWavBytes(sampleRate = 16_000): Uint8Array {
  const samples = sampleRate;
  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i++) {
    view.setInt16(
      44 + i * 2,
      Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 20_000),
      true,
    );
  }
  return bytes;
}

describe('upload derivative plan and producers', () => {
  test('plan maps media types, falls back to extension, queues nothing else', () => {
    expect(derivativeKindsForUpload({ contentType: 'image/png' })).toEqual(['thumbnail']);
    expect(derivativeKindsForUpload({ contentType: 'audio/mpeg; codecs=mp3' })).toEqual([
      'waveform',
    ]);
    expect(derivativeKindsForUpload({ contentType: 'VIDEO/MP4' })).toEqual(['proxy', 'hls']);
    expect(
      derivativeKindsForUpload({ contentType: 'application/octet-stream', name: 'a.FLAC' }),
    ).toEqual(['waveform']);
    expect(derivativeKindsForUpload({ name: 'clip.webm' })).toEqual(['proxy', 'hls']);
    expect(derivativeKindsForUpload({ contentType: 'text/plain', name: 'a.png' })).toEqual([]);
    expect(derivativeKindsForUpload({ contentType: 'application/pdf' })).toEqual([]);
    expect(derivativeKindsForUpload({})).toEqual([]);
  });

  test('waveform recipe v1 produces 240 normalised peaks as JSON', async () => {
    const produced = await audioWaveformProducer.produce({
      sourceBytes: sineWavBytes(),
      sourceSha: 'b'.repeat(64),
      recipeVersion: 1,
    });
    expect(produced.contentType).toBe('application/json');
    const parsed = JSON.parse(new TextDecoder().decode(produced.bytes)) as {
      buckets: number;
      durationSeconds: number;
      peaks: number[];
    };
    expect(parsed.buckets).toBe(240);
    expect(parsed.peaks).toHaveLength(240);
    expect(Math.max(...parsed.peaks)).toBe(1);
    expect(parsed.durationSeconds).toBeGreaterThan(0.9);
    expect(parsed.durationSeconds).toBeLessThan(1.1);
    await expect(
      audioWaveformProducer.produce({
        sourceBytes: sineWavBytes(),
        sourceSha: 'b'.repeat(64),
        recipeVersion: 2,
      }),
    ).rejects.toThrow('recipe v2 is not implemented');
  });

  test('proxy recipe v1 produces a playable fragmented MP4 inside 720p', async () => {
    const fixture = spawnSync(
      process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg',
      [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc=size=640x360:rate=15:duration=1',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=1',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-shortest',
        '-movflags',
        '+frag_keyframe+empty_moov+default_base_moof',
        '-f',
        'mp4',
        'pipe:1',
      ],
      { maxBuffer: 32 * 1024 * 1024 },
    );
    expect(fixture.status).toBe(0);
    const produced = await videoProxyProducer.produce({
      sourceBytes: new Uint8Array(fixture.stdout),
      sourceSha: 'c'.repeat(64),
      recipeVersion: 1,
    });
    expect(produced.contentType).toBe('video/mp4');
    expect(new TextDecoder().decode(produced.bytes.slice(4, 8))).toBe('ftyp');
    expect(produced.bytes.byteLength).toBeGreaterThan(1_000);
    await expect(
      videoProxyProducer.produce({
        sourceBytes: new Uint8Array(fixture.stdout),
        sourceSha: 'c'.repeat(64),
        recipeVersion: 2,
      }),
    ).rejects.toThrow('recipe v2 is not implemented');
  });

  test('hls recipe v1 produces a VOD playlist plus segment blobs (row 28)', async () => {
    const fixture = spawnSync(
      process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg',
      [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc=size=640x360:rate=15:duration=2',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=2',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-shortest',
        '-movflags',
        '+frag_keyframe+empty_moov+default_base_moof',
        '-f',
        'mp4',
        'pipe:1',
      ],
      { maxBuffer: 32 * 1024 * 1024 },
    );
    expect(fixture.status).toBe(0);
    const produced = await hlsProducer.produce({
      sourceBytes: new Uint8Array(fixture.stdout),
      sourceSha: 'd'.repeat(64),
      recipeVersion: 1,
    });
    expect(produced.contentType).toBe('application/vnd.apple.mpegurl');
    const playlist = new TextDecoder().decode(produced.bytes);
    expect(playlist.startsWith('#EXTM3U')).toBe(true);
    expect(playlist).toContain('#EXT-X-ENDLIST');
    expect(produced.extraBlobs?.length).toBeGreaterThan(0);
    const segments = (produced.metadata?.segments ?? []) as {
      name: string;
      sha256: string;
      sizeBytes: number;
    }[];
    expect(segments).toHaveLength(produced.extraBlobs?.length ?? 0);
    for (const [index, segment] of segments.entries()) {
      expect(playlist).toContain(segment.name);
      expect(segment.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(segment.sizeBytes).toBe(produced.extraBlobs?.[index]?.bytes.byteLength ?? -1);
      expect(produced.extraBlobs?.[index]?.contentType).toBe('video/mp2t');
    }
    await expect(
      hlsProducer.produce({
        sourceBytes: new Uint8Array(fixture.stdout),
        sourceSha: 'd'.repeat(64),
        recipeVersion: 2,
      }),
    ).rejects.toThrow('recipe v2 is not implemented');
  });
});
