import { type AudioEffectsState, DEFAULT_AUDIO_EFFECTS } from '@dockflow/client/lib/video-audio';
import {
  DEFAULT_DISPLAY,
  DEFAULT_EFFECTS,
  type DeinterlaceMode,
  type DisplayState,
  type EffectsState,
} from '@dockflow/client/lib/video-display';
import type { MediaStreamDetail } from '@dockflow/client/lib/video-metadata';

/** Rich stream detail (slice 14 §13): profile/level, pixel format,
 * bit depth, colour/HDR, channel layout, sample rate, per-stream
 * bitrate, attachment filename/mimetype. */
export type VideoStreamInfo = MediaStreamDetail;

export interface VideoProbe {
  container: string;
  extension: string;
  durationSec: number | null;
  bitrate: number | null;
  streams: VideoStreamInfo[];
  chapters: Array<{ startSec: number; endSec: number; title: string | null }>;
  tags: Record<string, string>;
}

export type PipelineKind = 'direct' | 'remux' | 'audio-transcode' | 'transcode' | 'burn-in';

export interface VideoAdjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
  hue: number;
}
export interface VideoOptions {
  audioStream: number | null;
  burnSubtitle: number | null;
  deinterlace: DeinterlaceMode;
  adjustments: VideoAdjustments;
  /** Slice 11 §8 server effect filters + overlays. */
  effects: EffectsState;
  /** Slice 11 §8 geometry; client-live, snapshot honours it. */
  display: DisplayState;
  maxHeight: number | null;
  /** A/V sync: positive delays audio, negative advances it (slice 9). */
  audioDelayMs: number;
  /** Slice 12 §10 ordered audio effects chain. */
  audio: AudioEffectsState;
}
export const DEFAULT_VIDEO_OPTIONS: VideoOptions = {
  audioStream: null,
  burnSubtitle: null,
  deinterlace: 'off',
  adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
  effects: DEFAULT_EFFECTS,
  display: DEFAULT_DISPLAY,
  maxHeight: null,
  audioDelayMs: 0,
  audio: DEFAULT_AUDIO_EFFECTS,
};
export interface Rendition {
  id: string;
  width: number;
  height: number;
  videoBitrate: number;
  audioBitrate: number;
}
