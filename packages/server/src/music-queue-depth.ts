import { buildContextQueue } from '@dockflow/client/lib/build-context-queue';
import { clearQueuedItems } from '@dockflow/client/lib/clear-queued-items';
import { insertQueuedItems } from '@dockflow/client/lib/insert-queued-items';
import { queueTiming } from '@dockflow/client/lib/music-queue-depth-queue-timing';
import { queueSummary } from '@dockflow/client/lib/queue-summary';
import { returnToContextIndex } from '@dockflow/client/lib/return-to-context-index';
import { QUEUE_CONTEXT_KINDS } from '@dockflow/plugin-music/functions/music-queue-depth';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/** Music slice 43: queue depth procedures (auto-MCP). Pure transforms over
 * the queue state the panel persists via music.setQueue. */
const itemInput = z.object({
  trackId: z.number().int().nullable(),
  title: z.string().min(1).max(500),
  artist: z.string().max(500),
  artworkUrl: z.string().max(2000).nullable(),
  url: z.string().max(4000).nullable(),
  durationMs: z.number().int().nullable(),
  origin: z.enum(['context', 'queued']).optional(),
});
const stateInput = z.object({
  items: z.array(itemInput).max(1000),
  currentIndex: z.number().int().min(-1).max(999),
  contextLabel: z.string().max(200).default(''),
  contextKind: z
    .enum(QUEUE_CONTEXT_KINDS as [string, ...string[]])
    .optional()
    .transform((kind) => kind as (typeof QUEUE_CONTEXT_KINDS)[number] | undefined),
  shuffle: z.boolean().default(false),
  repeat: z.enum(['off', 'all', 'one']).default('off'),
});

export const musicQueueDepthProcedures = {
  queueContextBuild: protectedProcedure
    .input(
      z.object({
        items: z.array(itemInput).max(1000),
        kind: z
          .enum(QUEUE_CONTEXT_KINDS as [string, ...string[]])
          .transform((kind) => kind as (typeof QUEUE_CONTEXT_KINDS)[number]),
        label: z.string().max(200),
        startIndex: z.number().int().min(0).max(999).default(0),
        shuffle: z.boolean().default(false),
        repeat: z.enum(['off', 'all', 'one']).default('off'),
      }),
    )
    .query(({ input }) => buildContextQueue(input.items, input)),
  queueInsert: protectedProcedure
    .input(
      z.object({
        state: stateInput,
        items: z.array(itemInput).min(1).max(100),
        mode: z.enum(['next', 'append']),
        order: z.enum(['fifo', 'lifo']).default('fifo'),
      }),
    )
    .query(({ input }) => insertQueuedItems(input.state, input.items, input.mode, input.order)),
  queueClearQueued: protectedProcedure
    .input(z.object({ state: stateInput }))
    .query(({ input }) => clearQueuedItems(input.state)),
  queueTiming: protectedProcedure
    .input(
      z.object({
        state: stateInput,
        nowMs: z.number().int().min(0),
        positionMs: z.number().min(0).default(0),
        rate: z.number().min(0.25).max(4).default(1),
      }),
    )
    .query(({ input }) => ({
      timing: queueTiming(input.state, input),
      summary: queueSummary(input.state),
      returnToContextIndex: returnToContextIndex(input.state),
    })),
};
