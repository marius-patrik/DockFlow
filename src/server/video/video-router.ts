import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  COLOUR_SPACES,
  DEFAULT_DISPLAY,
  DEFAULT_EFFECTS,
  DEINTERLACE_MODES,
  type DisplayState,
  SCOPE_OVERLAYS,
  TONE_MAP_CURVES,
} from '../../lib/video-display';
import {
  FRAME_EXTRACTION_MODES,
  SNAPSHOT_FORMATS,
  SNAPSHOT_RESOLUTIONS,
} from '../../lib/video-snapshot';
import { hostProcedure, protectedProcedure, t } from '../procedure';
import { videoAudioProcedures } from '../video-audio';
import { videoCastProcedures } from '../video-cast';
import { videoConvertProcedures } from '../video-convert';
import { videoDiscProcedures } from '../video-disc';
import { videoExtensionProcedures } from '../video-extensions';
import { videoHotkeyProcedures } from '../video-hotkeys';
import { videoInterfaceProcedures } from '../video-interface';
import { videoLibraryProcedures } from '../video-library';
import { videoMetadataProcedures } from '../video-metadata';
import { videoMoreProcedures } from '../video-more';
import { videoNetworkProcedures } from '../video-network';
import { videoOpenProcedures } from '../video-open';
import { videoPlaylistProcedures } from '../video-playlist';
import { videoPreferenceProcedures } from '../video-preferences';
import { videoRecordingProcedures } from '../video-recording';
import { videoSoutProcedures } from '../video-sout';
import { videoStreamingProcedures } from '../video-streaming';
import { videoSubtitleProcedures } from '../video-subtitles';
import { capabilitiesInput } from './capabilities-input';
import { extractFrames } from './extract-frames';
import { openSession } from './open-session';
import { probeFile } from './probe-file';
import { publicSession } from './public-session';
import { resolveVideoSource } from './resolve-video-source';
import { runVideoCommand } from './run-video-command';
import { storyboard } from './storyboard';
import { takeSnapshot } from './take-snapshot';
import { FFMPEG } from './video-constants';
import {
  audioInput,
  displayInput,
  effectsInput,
  snapshotOptionsInput,
  snapshotSaveInput,
} from './video-inputs';
import { sessions } from './video-session-state';
import type { PipelineKind, VideoOptions } from './video-types';

export const videoRouter = t.router({
  ...videoAudioProcedures,
  ...videoCastProcedures,
  ...videoExtensionProcedures,
  ...videoHotkeyProcedures,
  ...videoInterfaceProcedures,
  ...videoLibraryProcedures,
  ...videoMetadataProcedures,
  ...videoConvertProcedures,
  ...videoNetworkProcedures,
  ...videoDiscProcedures,
  ...videoMoreProcedures,
  ...videoOpenProcedures,
  ...videoPlaylistProcedures,
  ...videoPreferenceProcedures,
  ...videoRecordingProcedures,
  ...videoSoutProcedures,
  ...videoSubtitleProcedures,
  ...videoStreamingProcedures,
  capabilities: protectedProcedure.query(async () => {
    const [version, encoders] = await Promise.all([
      runVideoCommand([FFMPEG, '-version'], 10_000),
      runVideoCommand([FFMPEG, '-hide_banner', '-encoders'], 10_000),
    ]);
    const has = (name: string) =>
      encoders.stdout.includes(` ${name} `) || encoders.stdout.includes(` ${name}\n`);
    return {
      ffmpeg: version.stdout.split('\n')[0] ?? 'unknown',
      encoders: {
        libx264: has('libx264'),
        libx265: has('libx265'),
        libsvtav1: has('libsvtav1'),
        libvpxVp9: has('libvpx-vp9'),
        aac: has('aac'),
        libopus: has('libopus'),
      },
      pipelines: ['direct', 'remux', 'audio-transcode', 'transcode', 'burn-in'] as PipelineKind[],
    };
  }),
  displayCatalogue: protectedProcedure.query(() => ({
    deinterlaceModes: DEINTERLACE_MODES,
    toneMapCurves: TONE_MAP_CURVES,
    colourSpaces: COLOUR_SPACES,
    scopeOverlays: SCOPE_OVERLAYS,
    defaultDisplay: DEFAULT_DISPLAY,
    defaultEffects: DEFAULT_EFFECTS,
    geometry: 'client-live CSS transform; snapshot applies geometry server-side',
    effects: 'server ffmpeg filter chain; reopening the session applies them',
  })),
  probe: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ ctx, input }) => {
      const { abs } = await resolveVideoSource(ctx.session.user.id, input.path);
      return probeFile(abs);
    }),
  open: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        capabilities: capabilitiesInput,
        options: z
          .object({
            audioStream: z.number().int().min(0).nullable().default(null),
            burnSubtitle: z.number().int().min(0).nullable().default(null),
            deinterlace: z.enum(DEINTERLACE_MODES).default('off'),
            effects: effectsInput,
            display: displayInput,
            adjustments: z
              .object({
                brightness: z.number().min(-1).max(1).default(0),
                contrast: z.number().min(0).max(2).default(1),
                saturation: z.number().min(0).max(3).default(1),
                gamma: z.number().min(0.1).max(10).default(1),
                hue: z.number().min(-180).max(180).default(0),
              })
              .prefault({}),
            maxHeight: z.number().int().min(144).max(4320).nullable().default(null),
            audioDelayMs: z.number().int().min(-60000).max(60000).default(0),
            audio: audioInput,
          })
          .prefault({}),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      publicSession(
        await openSession(
          ctx.session.user.id,
          input.path,
          input.capabilities,
          input.options as VideoOptions,
        ),
      ),
    ),
  snapshotCatalogue: protectedProcedure.query(() => ({
    formats: SNAPSHOT_FORMATS,
    resolutions: SNAPSHOT_RESOLUTIONS,
    extractionModes: FRAME_EXTRACTION_MODES,
    maxExtractionFrames: 120,
    naming:
      'sequential {seq} naming in the save folder; collisions bump the sequence, never overwrite',
    clipboard: 'panel copies a PNG frame into the Dockflow clipboard system',
  })),
  snapshot: hostProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        positionSec: z
          .number()
          .min(0)
          .max(7 * 24 * 3600),
        display: displayInput.optional(),
        format: z.enum(['jpeg', 'png']).optional(),
        options: snapshotOptionsInput.optional(),
        ...snapshotSaveInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const session = sessions.get(input.id);
      if (!session || session.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown video session' });
      const result = await takeSnapshot(session, {
        positionSec: input.positionSec,
        display: input.display as DisplayState | undefined,
        options: { ...input.options, ...(input.format ? { format: input.format } : {}) },
        subtitleIndex: input.subtitleIndex,
        directory: input.directory,
        pattern: input.pattern,
        title: input.title,
      });
      return { ...result, url: `/api/video/snapshot/${session.id}/${result.name}` };
    }),
  frameExtraction: hostProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        mode: z.enum(FRAME_EXTRACTION_MODES).default('burst'),
        startSec: z
          .number()
          .min(0)
          .max(7 * 24 * 3600)
          .default(0),
        endSec: z
          .number()
          .min(0)
          .max(7 * 24 * 3600)
          .nullable()
          .default(null),
        count: z.number().int().min(1).max(60).default(5),
        intervalSec: z.number().min(0.04).max(3600).default(1),
        sceneThreshold: z.number().min(0.05).max(0.95).default(0.4),
        display: displayInput.optional(),
        options: snapshotOptionsInput.optional(),
        ...snapshotSaveInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const session = sessions.get(input.id);
      if (!session || session.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown video session' });
      const result = await extractFrames(session, {
        mode: input.mode,
        startSec: input.startSec,
        endSec: input.endSec,
        count: input.count,
        intervalSec: input.intervalSec,
        sceneThreshold: input.sceneThreshold,
        display: input.display as DisplayState | undefined,
        options: input.options,
        subtitleIndex: input.subtitleIndex,
        directory: input.directory,
        pattern: input.pattern,
        title: input.title,
      });
      return {
        mode: result.mode,
        frames: result.frames.map((frame) => ({
          ...frame,
          url: `/api/video/snapshot/${session.id}/${frame.name}`,
        })),
      };
    }),
  storyboard: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const session = sessions.get(input.id);
      if (!session || session.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown video session' });
      const board = await storyboard(session);
      return { ...board, urlTemplate: `/api/video/storyboard/${session.id}/sb{index}.jpg` };
    }),
  session: protectedProcedure.input(z.object({ id: z.string().uuid() })).query(({ ctx, input }) => {
    const session = sessions.get(input.id);
    if (!session || session.userId !== ctx.session.user.id) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown video session' });
    }
    return publicSession(session);
  }),
  state: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        positionSec: z
          .number()
          .min(0)
          .max(7 * 24 * 3600),
      }),
    )
    .mutation(({ ctx, input }) => {
      const session = sessions.get(input.id);
      if (!session || session.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown video session' });
      }
      session.positionSec = input.positionSec;
      return { id: session.id, positionSec: session.positionSec };
    }),
  close: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(({ ctx, input }) => {
      const session = sessions.get(input.id);
      if (session?.userId === ctx.session.user.id) sessions.delete(input.id);
      return { closed: true };
    }),
});
