import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  decidePipelineKind,
  mergeWatchPosition,
  orderPipelineJobs,
  resolveRangeRequest,
  segmentCacheEviction,
  VIDEO_PIPELINE_CATALOGUE,
  VIDEO_WORKER_CAPS,
  videoContextPayload,
} from '@dockflow/client/lib/video-pipeline';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Video slice 28 (parity §31): server pipeline procedures.
 * Auto-MCP; decisions come from the pure engine. Signed stream
 * tokens are HMAC-SHA256 bound to account + session + expiry; the
 * secret comes from DOCKFLOW_STREAM_SECRET or a per-process random
 * value (tokens then die with the process, stated in the result).
 */
const streamSecret = process.env.DOCKFLOW_STREAM_SECRET ?? randomBytes(32).toString('hex');
const secretIsEphemeral = !process.env.DOCKFLOW_STREAM_SECRET;

export function signStreamToken(accountId: string, sessionId: string, expiresAtMs: number): string {
  const payload = Buffer.from(
    JSON.stringify({ a: accountId, s: sessionId, e: expiresAtMs }),
  ).toString('base64url');
  const signature = createHmac('sha256', streamSecret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyStreamToken(
  token: string,
  accountId: string,
  nowMs: number,
): { valid: boolean; sessionId: string | null; reason: string } {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return { valid: false, sessionId: null, reason: 'malformed token' };
  const expected = createHmac('sha256', streamSecret).update(payload).digest('base64url');
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted))
    return { valid: false, sessionId: null, reason: 'bad signature' };
  let parsed: { a?: unknown; s?: unknown; e?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as typeof parsed;
  } catch (error) {
    ignoreCaughtError(
      'verify stream token in video pipeline',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return { valid: false, sessionId: null, reason: 'malformed payload' };
  }
  if (parsed.a !== accountId) return { valid: false, sessionId: null, reason: 'account mismatch' };
  if (typeof parsed.e !== 'number' || parsed.e < nowMs)
    return { valid: false, sessionId: null, reason: 'expired' };
  return {
    valid: true,
    sessionId: typeof parsed.s === 'string' ? parsed.s : null,
    reason: 'ok',
  };
}

const watchPositionInput = z.object({
  mediaId: z.string().max(512),
  positionSec: z.number().min(0).max(1_000_000),
  durationSec: z.number().min(0).max(1_000_000).nullable(),
  revision: z.number().int().min(0).max(1_000_000_000),
  updatedAtMs: z.number().min(0),
  finished: z.boolean(),
});

export const videoPipelineProcedures = {
  pipelineCatalogue: protectedProcedure.query(() => ({
    catalogue: VIDEO_PIPELINE_CATALOGUE,
    workerCaps: VIDEO_WORKER_CAPS,
  })),
  pipelineDecide: protectedProcedure
    .input(
      z.object({
        container: z.boolean(),
        video: z.boolean(),
        audio: z.boolean(),
        burnSubtitle: z.boolean().default(false),
        filters: z.boolean().default(false),
      }),
    )
    .query(({ input }) => decidePipelineKind(input)),
  pipelineJobsPlan: protectedProcedure
    .input(
      z.object({
        jobs: z
          .array(
            z.object({
              id: z.string().max(128),
              kind: z.enum(['probe', 'thumbnail', 'transcode', 'convert', 'record']),
              accountId: z.string().max(128),
              queuedAtMs: z.number().min(0),
            }),
          )
          .max(500),
      }),
    )
    .query(({ input }) => ({ ordered: orderPipelineJobs(input.jobs) })),
  pipelineCachePlan: protectedProcedure
    .input(
      z.object({
        quotaBytes: z.number().min(0),
        entries: z
          .array(
            z.object({
              key: z.string().max(256),
              accountId: z.string().max(128),
              sizeBytes: z.number().min(0),
              lastUsedMs: z.number().min(0),
              pinned: z.boolean(),
            }),
          )
          .max(5000),
      }),
    )
    .query(({ input }) => segmentCacheEviction(input.entries, input.quotaBytes)),
  pipelineRangeResolve: protectedProcedure
    .input(
      z.object({
        sizeBytes: z.number().min(0),
        mtimeMs: z.number().min(0),
        range: z.string().max(128).nullable().default(null),
        ifRange: z.string().max(128).nullable().default(null),
        ifNoneMatch: z.string().max(128).nullable().default(null),
      }),
    )
    .query(({ input }) => resolveRangeRequest(input)),
  pipelineWatchMerge: protectedProcedure
    .input(z.object({ a: watchPositionInput, b: watchPositionInput }))
    .query(({ input }) => ({ merged: mergeWatchPosition(input.a, input.b) })),
  pipelineContextPayload: protectedProcedure
    .input(
      z.object({
        title: z.string().max(512),
        path: z.string().max(1024).nullable().default(null),
        positionSec: z.number().min(0),
        durationSec: z.number().min(0).nullable().default(null),
        pipeline: z.string().max(64).nullable().default(null),
        selection: z.string().max(512).nullable().default(null),
      }),
    )
    .query(({ input }) => videoContextPayload(input)),
  pipelineSignedUrl: protectedProcedure
    .input(
      z.object({
        sessionId: z.string().max(128),
        ttlMinutes: z.number().min(1).max(1440).default(60),
      }),
    )
    .query(({ ctx, input }) => {
      const expiresAtMs = Date.now() + input.ttlMinutes * 60_000;
      const token = signStreamToken(ctx.session.user.id, input.sessionId, expiresAtMs);
      return {
        url: `/api/video/stream/${input.sessionId}?token=${token}`,
        expiresAt: new Date(expiresAtMs).toISOString(),
        secretIsEphemeral,
      };
    }),
  pipelineSignedVerify: protectedProcedure
    .input(z.object({ token: z.string().max(1024) }))
    .query(({ ctx, input }) => verifyStreamToken(input.token, ctx.session.user.id, Date.now())),
};
