import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { assessSamples } from '@dockflow/client/lib/assess-samples';
import { fairQueueOrder } from '@dockflow/client/lib/fair-queue-order';
import { ladderFallback } from '@dockflow/client/lib/ladder-fallback';
import { recoveryPlan } from '@dockflow/client/lib/recovery-plan';
import { sessionHealth } from '@dockflow/client/lib/session-health';
import { transcodeCost } from '@dockflow/client/lib/transcode-cost';
import {
  VIDEO_MEMORY_CAPS,
  VIDEO_PERFORMANCE_BUDGETS,
  VIDEO_PERFORMANCE_CATALOGUE,
} from '@dockflow/client/lib/video-performance';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Video slice 26 (parity §29): performance & reliability procedures.
 * Live cache usage is a bounded walk of data/video-cache; every
 * decision (budget verdict, ladder cap, queue order, recovery,
 * health, cost) comes from the pure engine. Auto-MCP.
 */

const CACHE_DIR = path.join(process.cwd(), 'data', 'video-cache');
const MAX_WALK_ENTRIES = 4000;

async function directoryUsage(dir: string): Promise<{ bytes: number; entries: number }> {
  let bytes = 0;
  let entries = 0;
  const stack = [dir];
  while (stack.length > 0 && entries < MAX_WALK_ENTRIES) {
    const current = stack.pop();
    if (!current) break;
    let children: string[];
    try {
      children = await readdir(current);
    } catch {
      continue;
    }
    for (const child of children) {
      if (entries >= MAX_WALK_ENTRIES) break;
      entries += 1;
      const childPath = path.join(current, child);
      try {
        const info = await stat(childPath);
        if (info.isDirectory()) stack.push(childPath);
        else bytes += info.size;
      } catch {
        // Entry vanished mid-walk (cache churn); skip it.
      }
    }
  }
  return { bytes, entries };
}

const samplesInput = z.object({
  direct: z.array(z.number()).max(500).default([]),
  remux: z.array(z.number()).max(500).default([]),
  transcodeFirstSegment: z.array(z.number()).max(500).default([]),
  seek: z.array(z.number()).max(500).default([]),
});

export const videoPerformanceProcedures = {
  performanceStatus: protectedProcedure.query(async () => {
    const [segmentCache, storyboardCache] = await Promise.all([
      directoryUsage(CACHE_DIR),
      directoryUsage(path.join(CACHE_DIR, 'storyboard')),
    ]);
    return {
      budgets: VIDEO_PERFORMANCE_BUDGETS,
      caps: VIDEO_MEMORY_CAPS,
      segmentCacheBytes: segmentCache.bytes,
      segmentCacheEntries: segmentCache.entries,
      storyboardCacheBytes: storyboardCache.bytes,
      catalogue: VIDEO_PERFORMANCE_CATALOGUE,
    };
  }),
  performanceAssess: protectedProcedure.input(samplesInput).query(({ input }) => ({
    assessments: [
      assessSamples('direct', input.direct),
      assessSamples('remux', input.remux),
      assessSamples('transcode-first-segment', input.transcodeFirstSegment),
      assessSamples('seek', input.seek),
    ],
  })),
  ladderFallback: protectedProcedure
    .input(
      z.object({
        sourceHeight: z.number().int().min(144).max(8640),
        codec: z.string().min(1).max(40),
        realtimeFactor: z.number().min(0).max(100),
      }),
    )
    .query(({ input }) => ladderFallback(input)),
  transcodeQueuePlan: protectedProcedure
    .input(
      z.object({
        jobs: z
          .array(
            z.object({
              id: z.string().min(1).max(120),
              accountId: z.string().min(1).max(120),
              state: z.enum(['queued', 'running', 'done', 'cancelled']),
              queuedAtMs: z.number(),
            }),
          )
          .max(500),
      }),
    )
    .query(({ input }) => ({
      order: fairQueueOrder(input.jobs),
      encoderSlots: VIDEO_MEMORY_CAPS.encoderSlots,
    })),
  recoveryPlan: protectedProcedure
    .input(
      z.object({
        positionSec: z.number().min(0),
        queueLength: z.number().int().min(0).max(1000),
        crashKind: z.string().min(1).max(80),
      }),
    )
    .query(({ input }) => recoveryPlan(input)),
  sessionHealth: protectedProcedure
    .input(
      z.object({
        samples: z.array(z.object({ atSec: z.number(), heapMb: z.number() })).max(2000),
      }),
    )
    .query(({ input }) => sessionHealth(input.samples)),
  transcodeCost: protectedProcedure
    .input(
      z.object({
        durationSec: z
          .number()
          .min(0)
          .max(7 * 24 * 3600),
        height: z.number().int().min(144).max(8640),
        realtimeFactor: z.number().min(0.01).max(100),
        cores: z.number().int().min(1).max(256).optional(),
      }),
    )
    .query(({ input }) => transcodeCost(input)),
};
