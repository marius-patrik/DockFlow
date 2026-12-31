import { randomBytes } from 'node:crypto';
import { decidePipelineKind } from '@dockflow/client/lib/decide-pipeline-kind';
import { mergeWatchPosition } from '@dockflow/client/lib/merge-watch-position';
import { orderPipelineJobs } from '@dockflow/client/lib/order-pipeline-jobs';
import { resolveRangeRequest } from '@dockflow/client/lib/resolve-range-request';
import { segmentCacheEviction } from '@dockflow/client/lib/segment-cache-eviction';
import { videoContextPayload } from '@dockflow/client/lib/video-context-payload';
import { VIDEO_PIPELINE_CATALOGUE, VIDEO_WORKER_CAPS } from '@dockflow/client/lib/video-pipeline';
import { z } from 'zod';
import { protectedProcedure } from './procedure';
import { signStreamToken } from './sign-stream-token';
import { verifyStreamToken } from './verify-stream-token';

/**
 * Video slice 28 (parity §31): server pipeline procedures.
 * Auto-MCP; decisions come from the pure engine. Signed stream
 * tokens are HMAC-SHA256 bound to account + session + expiry; the
 * secret comes from DOCKFLOW_STREAM_SECRET or a per-process random
 * value (tokens then die with the process, stated in the result).
 */
export const streamSecret = process.env.DOCKFLOW_STREAM_SECRET ?? randomBytes(32).toString('hex');

const secretIsEphemeral = !process.env.DOCKFLOW_STREAM_SECRET;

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
