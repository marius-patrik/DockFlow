import { audioFocusActions } from '@dockflow/client/lib/audio-focus-actions';
import { exportVideoState } from '@dockflow/client/lib/export-video-state';
import { importVideoState } from '@dockflow/client/lib/import-video-state';
import { normalizeSnapshot } from '@dockflow/client/lib/normalize-snapshot';
import { recoverSession } from '@dockflow/client/lib/recover-session';
import { sleepTimerPlan } from '@dockflow/client/lib/sleep-timer-plan';
import { stateKeyFor } from '@dockflow/client/lib/state-key-for';
import { wakeStatus } from '@dockflow/client/lib/wake-status';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Video slice 34 (parity §37): session/state decisions. Auto-MCP;
 * pure engine, credentials stripped from every source identity.
 */
const player = z
  .object({
    id: z.string().max(80).optional(),
    source: z.string().max(4096),
    positionSec: z.number().optional(),
    durationSec: z.number().optional(),
    rate: z.number().optional(),
    volume: z.number().optional(),
    audioTrack: z.number().optional(),
    subtitleTrack: z.number().optional(),
    queue: z.array(z.string().max(4096)).max(500).optional(),
    queueIndex: z.number().optional(),
    playing: z.boolean().optional(),
  })
  .passthrough();

export const videoSessionProcedures = {
  sessionRecover: protectedProcedure
    .input(z.object({ snapshot: z.unknown(), now: z.number().optional() }))
    .query(({ input }) => recoverSession(input.snapshot, input.now ?? Date.now())),
  sessionStateKey: protectedProcedure
    .input(z.object({ source: z.string().max(4096) }))
    .query(({ input }) => ({ key: stateKeyFor(input.source) })),
  sessionFocus: protectedProcedure
    .input(
      z.object({
        players: z.array(player).max(16),
        startingId: z.string().max(80),
        policy: z.enum(['pause-others', 'duck-others', 'allow-all']).default('pause-others'),
        exceptionIds: z.array(z.string().max(80)).max(16).default([]),
      }),
    )
    .query(({ input }) => ({
      actions: audioFocusActions(
        normalizeSnapshot({ players: input.players }).players,
        input.startingId,
        input.policy,
        input.exceptionIds,
      ),
    })),
  sessionSleepTimer: protectedProcedure
    .input(
      z.object({
        mode: z.enum(['minutes', 'end-of-item', 'end-of-chapter']),
        minutes: z.number().optional(),
        positionSec: z.number().optional(),
        durationSec: z.number().optional(),
        rate: z.number().optional(),
        chapterEndsSec: z.array(z.number()).max(1000).optional(),
        action: z.enum(['pause', 'stop']).optional(),
      }),
    )
    .query(({ input }) => sleepTimerPlan(input)),
  sessionWake: protectedProcedure
    .input(z.object({ scheduledAt: z.number(), now: z.number().optional() }))
    .query(({ input }) => ({ status: wakeStatus(input.scheduledAt, input.now ?? Date.now()) })),
  sessionExport: protectedProcedure
    .input(
      z.object({ session: z.unknown(), preferences: z.record(z.string(), z.unknown()).optional() }),
    )
    .query(({ input }) =>
      exportVideoState({ session: input.session, preferences: input.preferences, now: Date.now() }),
    ),
  sessionImport: protectedProcedure
    .input(z.object({ json: z.string().max(2_000_000) }))
    .query(({ input }) => importVideoState(input.json)),
};
