import { z } from 'zod';
import {
  AUDIO_STAGES,
  COMPRESSOR_PRESET_NAMES,
  CROSSFEED_PROFILES,
  EQ_PRESET_NAMES,
  REPLAYGAIN_MODES,
  RESAMPLE_QUALITIES,
  SPATIAL_MODES,
} from '../../lib/video-audio';
import { COLOUR_SPACES, SCOPE_OVERLAYS, TONE_MAP_CURVES } from '../../lib/video-display';
import { SNAPSHOT_FORMATS, SNAPSHOT_RESOLUTIONS } from '../../lib/video-snapshot';

export const displayInput = z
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

export const effectsInput = z
  .object({
    sharpen: z.number().min(0).max(2).default(0),
    blur: z.number().min(0).max(20).default(0),
    grain: z.number().min(0).max(100).default(0),
    sepia: z.number().min(0).max(1).default(0),
    invert: z.boolean().default(false),
    posterize: z.number().int().min(0).max(64).default(0),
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

export const audioInput = z
  .object({
    bypassAll: z.boolean().default(false),
    order: z
      .array(z.enum(AUDIO_STAGES))
      .max(8)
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
  })
  .prefault({});

export const snapshotOptionsInput = z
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
export const snapshotSaveInput = {
  subtitleIndex: z.number().int().min(0).nullable().default(null),
  directory: z.string().max(512).default(''),
  pattern: z.string().max(200).default('{title}-{time}s'),
  title: z.string().max(300).optional(),
};
