import { dspSpec } from '@dockflow/client/lib/dsp-spec';
import { normaliseDspPrefs } from '@dockflow/client/lib/normalise-dsp-prefs';
import { playbackRecoveryPlan } from '@dockflow/client/lib/playback-recovery-plan';
import { resolvePlaybackGain } from '@dockflow/client/lib/resolve-playback-gain';
import { seekBarModel } from '@dockflow/client/lib/seek-bar-model';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Music playback engine (slice 32, contract
 * .agents/requirements/music-playback-engine.md): resolves the same gain/DSP
 * spec the panel executes, for MCP/agent callers. Pure computation,
 * no media access.
 */

const dspPrefsInput = z
  .object({
    replayGainMode: z.enum(['off', 'track', 'album']).optional(),
    preampDb: z.number().min(-12).max(12).optional(),
    bassDb: z.number().min(-12).max(12).optional(),
    trebleDb: z.number().min(-12).max(12).optional(),
    balance: z.number().min(-1).max(1).optional(),
    mono: z.boolean().optional(),
    nightMode: z.boolean().optional(),
    introSkipSec: z.number().min(0).max(120).optional(),
  })
  .optional();

export const musicPlaybackProcedures = {
  playbackCatalogue: protectedProcedure.query(() => ({
    replayGainModes: ['off', 'track', 'album'],
    loudnessTargetLufs: -14,
    dspChain: ['eq-10-band', 'bass-shelf', 'treble-shelf', 'panner', 'compressor', 'gain'],
    sleepTimers: ['minutes', 'end-of-track', 'end-of-context'],
    recovery: '3 bounded retries with backoff, then skip with reason',
    status: {
      gaplessCrossfadeDualDeck: 'pending',
      pitchShift: 'pending',
      spatialHrtf: 'pending',
      bitPerfect: 'tauri-only',
    },
  })),
  playbackResolve: protectedProcedure
    .input(
      z.object({
        prefs: dspPrefsInput,
        track: z
          .object({
            replayGainTrackGainDb: z.number().nullable().optional(),
            replayGainTrackPeak: z.number().nullable().optional(),
            replayGainAlbumGainDb: z.number().nullable().optional(),
            replayGainAlbumPeak: z.number().nullable().optional(),
            loudnessLufs: z.number().nullable().optional(),
          })
          .optional(),
        positionSec: z.number().min(0).optional(),
        durationSec: z.number().min(0).optional(),
        buffered: z
          .array(z.tuple([z.number(), z.number()]))
          .max(64)
          .optional(),
      }),
    )
    .query(({ input }) => {
      const prefs = normaliseDspPrefs(input.prefs);
      return {
        prefs,
        gain: resolvePlaybackGain(prefs, input.track ?? {}),
        dsp: dspSpec(prefs),
        seekBar: seekBarModel({
          positionSec: input.positionSec ?? 0,
          durationSec: input.durationSec ?? 0,
          buffered: input.buffered ?? [],
        }),
      };
    }),
  playbackRecovery: protectedProcedure
    .input(
      z.object({
        attempt: z.number().int().min(0).max(10),
        errorKind: z.enum(['network', 'decode', 'src-not-supported', 'aborted', 'unknown']),
      }),
    )
    .query(({ input }) => playbackRecoveryPlan(input)),
};
