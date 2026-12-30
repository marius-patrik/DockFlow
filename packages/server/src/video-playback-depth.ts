import { effectiveVolume } from '@dockflow/client/lib/effective-volume';
import { liveDvr } from '@dockflow/client/lib/live-dvr';
import { nearestBookmark } from '@dockflow/client/lib/nearest-bookmark';
import { nextQueueItem } from '@dockflow/client/lib/next-queue-item';
import { normalizeOsdStyle } from '@dockflow/client/lib/normalize-osd-style';
import { osdMessage } from '@dockflow/client/lib/osd-message';
import { rendererStatus } from '@dockflow/client/lib/renderer-status';
import { seekStrategy } from '@dockflow/client/lib/seek-strategy';
import { shuffleOrder } from '@dockflow/client/lib/shuffle-order';
import { stopPlan } from '@dockflow/client/lib/stop-plan';
import { timelineBookmarks } from '@dockflow/client/lib/timeline-bookmarks';
import { timeshiftPlan } from '@dockflow/client/lib/timeshift-plan';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/** Video slice 36 (parity §5/§6): playback/timeline depth. Auto-MCP. */
export const videoPlaybackDepthProcedures = {
  playbackStopPlan: protectedProcedure
    .input(
      z.object({
        positionSec: z.number(),
        behaviour: z.enum(['keep-position', 'clear-position']),
      }),
    )
    .query(({ input }) => stopPlan(input.positionSec, input.behaviour)),
  playbackQueueNext: protectedProcedure
    .input(
      z.object({
        length: z.number(),
        index: z.number(),
        loop: z.enum(['off', 'one', 'all']),
        shuffle: z.boolean(),
        seed: z.number().optional(),
        history: z.array(z.number()).max(10_000).optional(),
      }),
    )
    .query(({ input }) => nextQueueItem(input)),
  playbackShuffleOrder: protectedProcedure
    .input(z.object({ length: z.number(), currentIndex: z.number(), seed: z.number() }))
    .query(({ input }) => shuffleOrder(input.length, input.currentIndex, input.seed)),
  playbackMasterVolume: protectedProcedure
    .input(
      z.object({
        panelVolume: z.number(),
        masterVolume: z.number(),
        panelMuted: z.boolean().optional(),
        masterMuted: z.boolean().optional(),
      }),
    )
    .query(({ input }) => effectiveVolume(input)),
  playbackOsd: protectedProcedure
    .input(
      z.object({
        kind: z.string().max(40),
        value: z.string().max(200),
        style: z
          .object({
            enabled: z.boolean().optional(),
            position: z.enum(['top-left', 'top-center', 'bottom-left', 'bottom-center']).optional(),
            durationMs: z.number().optional(),
            fontScale: z.number().optional(),
            opacity: z.number().optional(),
          })
          .nullable()
          .optional(),
      }),
    )
    .query(({ input }) => osdMessage(input.kind, input.value, input.style ?? null)),
  playbackOsdStyle: protectedProcedure
    .input(z.object({ style: z.record(z.string(), z.unknown()).nullable().optional() }))
    .query(({ input }) => normalizeOsdStyle(input.style as never)),
  playbackRenderer: protectedProcedure
    .input(
      z.object({
        surface: z.enum(['browser', 'pip', 'tauri']),
        hardwareDecode: z.boolean().nullable().optional(),
      }),
    )
    .query(({ input }) => rendererStatus(input)),
  playbackLiveDvr: protectedProcedure
    .input(
      z.object({
        windowStartSec: z.number(),
        liveEdgeSec: z.number(),
        positionSec: z.number(),
        liveThresholdSec: z.number().optional(),
      }),
    )
    .query(({ input }) => liveDvr(input)),
  playbackTimeshift: protectedProcedure
    .input(
      z.object({
        pausedForSec: z.number(),
        bitrateKbps: z.number(),
        capMinutes: z.number().optional(),
      }),
    )
    .query(({ input }) => timeshiftPlan(input)),
  playbackBookmarks: protectedProcedure
    .input(
      z.object({
        bookmarks: z.array(z.object({ atSec: z.number(), label: z.string().max(120) })).max(500),
        durationSec: z.number(),
      }),
    )
    .query(({ input }) => timelineBookmarks(input.bookmarks, input.durationSec)),
  playbackNearestBookmark: protectedProcedure
    .input(
      z.object({
        bookmarks: z.array(z.object({ atSec: z.number(), label: z.string().max(120) })).max(500),
        positionSec: z.number(),
        direction: z.union([z.literal(1), z.literal(-1)]),
      }),
    )
    .query(({ input }) => nearestBookmark(input.bookmarks, input.positionSec, input.direction)),
  playbackSeekStrategy: protectedProcedure
    .input(
      z.object({
        targetSec: z.number(),
        buffered: z.array(z.object({ startSec: z.number(), endSec: z.number() })).max(200),
        transcoded: z.boolean(),
        gopSec: z.number().optional(),
      }),
    )
    .query(({ input }) => seekStrategy(input)),
};
