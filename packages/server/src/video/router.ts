import {
  AUDIO_STAGES,
  COMPRESSOR_PRESET_NAMES,
  CROSSFEED_PROFILES,
  EQ_PRESET_NAMES,
  REPLAYGAIN_MODES,
  RESAMPLE_QUALITIES,
  SPATIAL_MODES,
} from '@dockflow/client/lib/video-audio';
import {
  COLOUR_SPACES,
  DEFAULT_DISPLAY,
  DEFAULT_EFFECTS,
  DEINTERLACE_MODES,
  type DisplayState,
  SCOPE_OVERLAYS,
  TONE_MAP_CURVES,
} from '@dockflow/client/lib/video-display';
import {
  FRAME_EXTRACTION_MODES,
  SNAPSHOT_FORMATS,
  SNAPSHOT_RESOLUTIONS,
} from '@dockflow/client/lib/video-snapshot';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { hostProcedure, protectedProcedure, t } from '../procedure';
import { videoAccessProcedures } from '../video-access';
import { videoAndMoreProcedures } from '../video-and-more';
import { videoAudioProcedures } from '../video-audio';
import { videoAudioCodecProcedures } from '../video-audio-codecs';
import { videoCastProcedures } from '../video-cast';
import { videoChapterProcedures } from '../video-chapters';
import { videoCodecProcedures } from '../video-codecs';
import { videoContainerProcedures } from '../video-containers';
import { videoConvertProcedures } from '../video-convert';
import { videoDiscProcedures } from '../video-disc';
import { videoEffectProcedures } from '../video-effects';
import { videoExtensionProcedures } from '../video-extensions';
import { videoHardLimitsProcedures } from '../video-hard-limits';
import { videoHomeProcedures } from '../video-home';
import { videoHotkeyProcedures } from '../video-hotkeys';
import { videoInterfaceProcedures } from '../video-interface';
import { videoLibraryProcedures } from '../video-library';
import { videoMenuProcedures } from '../video-menus';
import { videoMetadataProcedures } from '../video-metadata';
import { videoMoreProcedures } from '../video-more';
import { videoNetworkProcedures } from '../video-network';
import { videoOpenProcedures } from '../video-open';
import { videoPerformanceProcedures } from '../video-performance';
import { videoPipelineProcedures } from '../video-pipeline';
import { videoPlaybackDepthProcedures } from '../video-playback-depth';
import { videoPlaylistProcedures } from '../video-playlist';
import { videoPreferenceProcedures } from '../video-preferences';
import { videoPrivacyProcedures } from '../video-privacy';
import { videoRecordingProcedures } from '../video-recording';
import { videoSessionProcedures } from '../video-session';
import { videoSoutProcedures } from '../video-sout';
import { videoStreamingProcedures } from '../video-streaming';
import { videoSubtitleProcedures } from '../video-subtitles';
import { capabilitiesInput } from './capabilities-input';
import { extractFrames } from './extract-frames';
import { openSession } from './open-session';
import { probeFile } from './probe-file';
import { publicSession } from './public-session';
import { resolveVideoSource } from './resolve-video-source';
import { FFMPEG, run, sessions } from './session-store';
import { storyboard } from './storyboard';
import { takeSnapshot } from './take-snapshot';
import type { PipelineKind, VideoOptions } from './video-types';

const displayInput = z
  .object({
    aspect: z
      .enum(['default', '16:9', '4:3', '1:1', '16:10', '2.21:1', 'custom'])
      .default('default'),
    customAspect: z
      .number()
      .min(0.1)
      .max(10)
      .default(16 / 9),
    crop: z.enum(['none', '16:9', '16:10', '4:3', '1:1', 'custom']).default('none'),
    customCrop: z
      .number()
      .min(0.1)
      .max(10)
      .default(16 / 9),
    cropRect: z
      .object({
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        width: z.number().min(0.05).max(1),
        height: z.number().min(0.05).max(1),
      })
      .nullable()
      .default(null),
    fit: z.enum(['fit', 'fill', 'stretch', 'original']).default('fit'),
    zoom: z.number().min(0.25).max(8).default(1),
    panX: z.number().min(-1).max(1).default(0),
    panY: z.number().min(-1).max(1).default(0),
    rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
    flipHorizontal: z.boolean().default(false),
    flipVertical: z.boolean().default(false),
  })
  .prefault({});

const effectsInput = z
  .object({
    sharpen: z.number().min(0).max(2).default(0),
    blur: z.number().min(0).max(20).default(0),
    grain: z.number().min(0).max(100).default(0),
    sepia: z.number().min(0).max(1).default(0),
    invert: z.boolean().default(false),
    posterize: z.number().int().min(0).max(64).default(0),
    threshold: z.number().int().min(0).max(254).default(0),
    chromaKeyEnabled: z.boolean().default(false),
    chromaKeyColour: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#00ff00'),
    chromaKeyTolerance: z.number().min(0.01).max(1).default(0.3),
    chromaKeyBlend: z.number().min(0).max(1).default(0.1),
    motionBlur: z.number().int().min(0).max(16).default(0),
    gradient: z.boolean().default(false),
    edgeDetect: z.boolean().default(false),
    emboss: z.boolean().default(false),
    water: z.boolean().default(false),
    mirror: z.boolean().default(false),
    kaleidoscope: z.boolean().default(false),
    psychedelic: z.boolean().default(false),
    puzzle: z.boolean().default(false),
    detelecine: z.boolean().default(false),
    frameRate: z.number().min(0).max(240).default(0),
    motionInterpolate: z.boolean().default(false),
    toneMap: z.enum(TONE_MAP_CURVES).default('off'),
    customChain: z.string().max(512).default(''),
    colourSpace: z.enum(COLOUR_SPACES).default('off'),
    overlay: z
      .object({
        logoPath: z.string().max(1024).default(''),
        logoPosition: z
          .enum(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'])
          .default('bottom-right'),
        logoOpacity: z.number().min(0).max(1).default(0.8),
        marqueeText: z.string().max(200).default(''),
        marqueeScroll: z.boolean().default(true),
        marqueeFontSize: z.number().int().min(10).max(96).default(28),
        timecode: z.boolean().default(false),
        scope: z.enum(SCOPE_OVERLAYS).default('off'),
      })
      .prefault({}),
  })
  .prefault({});

const audioInput = z
  .object({
    bypassAll: z.boolean().default(false),
    order: z
      .array(z.enum(AUDIO_STAGES))
      .max(16)
      .default([...AUDIO_STAGES]),
    normalizeEnabled: z.boolean().default(false),
    normalizeTargetLufs: z.number().min(-36).max(-5).default(-14),
    eqEnabled: z.boolean().default(false),
    eqPreset: z.enum(EQ_PRESET_NAMES as [string, ...string[]]).default('flat'),
    eqBands: z.array(z.number().min(-20).max(20)).max(10).default([]),
    preampDb: z.number().min(-20).max(20).default(0),
    compressorEnabled: z.boolean().default(false),
    compressorPreset: z.enum(COMPRESSOR_PRESET_NAMES as [string, ...string[]]).default('night'),
    compThresholdDb: z.number().min(-60).max(0).default(-26),
    compRatio: z.number().min(1).max(20).default(8),
    compAttackMs: z.number().min(0.01).max(2000).default(5),
    compReleaseMs: z.number().min(1).max(9000).default(500),
    compMakeupDb: z.number().min(0).max(24).default(6),
    spatialMode: z.enum(SPATIAL_MODES).default('off'),
    stereoWidth: z.number().min(0).max(2.5).default(1.5),
    crossfeedProfile: z.enum(CROSSFEED_PROFILES).default('cmoy'),
    pitchSemitones: z.number().min(-12).max(12).default(0),
    karaokeEnabled: z.boolean().default(false),
    karaokeStrength: z.number().min(0).max(1).default(0.9),
    dialogueEnabled: z.boolean().default(false),
    replayGainMode: z.enum(REPLAYGAIN_MODES).default('off'),
    replayGainPreventClipping: z.boolean().default(true),
    resampleRate: z.number().int().min(0).max(192000).default(0),
    resampleQuality: z.enum(RESAMPLE_QUALITIES).default('standard'),
    channelMatrixEnabled: z.boolean().default(false),
    channelMatrix: z.array(z.number().min(-2).max(2)).max(16).default([]),
  })
  .prefault({});

const snapshotOptionsInput = z
  .object({
    format: z.enum(SNAPSHOT_FORMATS).default('jpeg'),
    includeSubtitles: z.boolean().default(false),
    includeAdjustments: z.boolean().default(true),
    includeCrop: z.boolean().default(true),
    resolution: z.enum(SNAPSHOT_RESOLUTIONS).default('original'),
    displayWidth: z.number().int().min(16).max(7680).default(1280),
    displayHeight: z.number().int().min(16).max(4320).default(720),
  })
  .prefault({});
const snapshotSaveInput = {
  subtitleIndex: z.number().int().min(0).nullable().default(null),
  directory: z.string().max(512).default(''),
  pattern: z.string().max(200).default('{title}-{time}s'),
  title: z.string().max(300).optional(),
};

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
  ...videoHardLimitsProcedures,
  ...videoHomeProcedures,
  ...videoEffectProcedures,
  ...videoMenuProcedures,
  ...videoAccessProcedures,
  ...videoSessionProcedures,
  ...videoAndMoreProcedures,
  ...videoPlaybackDepthProcedures,
  ...videoContainerProcedures,
  ...videoCodecProcedures,
  ...videoAudioCodecProcedures,
  ...videoChapterProcedures,
  ...videoPerformanceProcedures,
  ...videoPipelineProcedures,
  ...videoPrivacyProcedures,
  ...videoRecordingProcedures,
  ...videoSoutProcedures,
  ...videoSubtitleProcedures,
  ...videoStreamingProcedures,
  capabilities: protectedProcedure.query(async () => {
    const [version, encoders] = await Promise.all([
      run([FFMPEG, '-version'], 10_000),
      run([FFMPEG, '-hide_banner', '-encoders'], 10_000),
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
            // -1 disables audio entirely (slice 39, §4 video-only playback).
            audioStream: z.number().int().min(-1).nullable().default(null),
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
