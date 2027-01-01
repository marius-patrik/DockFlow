/** Shared Video panel declarations split from ../VideoPanel.tsx (god-file split). */
import { type AudioEffectsState, DEFAULT_AUDIO_EFFECTS } from '@/lib/video-audio';
import {
  DEFAULT_DISPLAY,
  DEFAULT_EFFECTS,
  type DeinterlaceMode,
  type DisplayState,
  type EffectsState,
} from '@/lib/video-display';

/**
 * Video panel (VLC parity, .agents/requirements/video-player.md): Shaka Player is
 * the one playback engine (HLS + DASH + DRM + offline; hls.js is
 * HLS-only), JASSUB (libass WASM) renders ASS subtitles at full
 * fidelity, WebVTT tracks ride native <track>. The server probes and
 * prepares every byte (direct Range / remux / transcode HLS); this
 * panel is playback surface + input. Transport overlay is content
 * (auto-hides); tools mirror into the global toolbar.
 */

export interface SubtitleTrack {
  index: number;
  codec: string;
  language: string | null;
  title: string | null;
  isDefault?: boolean;
  isForced?: boolean;
  ass: boolean;
  bitmap?: boolean;
  vttUrl: string;
  assUrl: string | null;
}

export interface OpenedVideo {
  id: string;
  title: string;
  pipeline: string;
  reason: string;
  manifestUrl: string | null;
  streamUrl: string | null;
  subtitles: SubtitleTrack[];
  subtitleFonts?: Array<{ index: number; codec: string; title: string | null; url: string }>;
  durationSec: number | null;
  renditions: Array<{ id: string; width: number; height: number }>;
  audioTracks: Array<{
    index: number;
    codec: string;
    language: string | null;
    title: string | null;
    channels: number | null;
    isDefault: boolean;
  }>;
  chapters: Array<{ startSec: number; endSec: number; title: string | null }>;
  fps: number | null;
  tags: Record<string, string>;
}
export interface VideoOptionsState {
  audioStream: number | null;
  burnSubtitle: number | null;
  deinterlace: DeinterlaceMode;
  effects: EffectsState;
  display: DisplayState;
  adjustments: {
    brightness: number;
    contrast: number;
    saturation: number;
    gamma: number;
    hue: number;
  };
  maxHeight: number | null;
  audioDelayMs: number;
  audio: AudioEffectsState;
}
export const DEFAULT_OPTIONS: VideoOptionsState = {
  audioStream: null,
  burnSubtitle: null,
  deinterlace: 'off',
  effects: DEFAULT_EFFECTS,
  display: DEFAULT_DISPLAY,
  adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
  maxHeight: null,
  audioDelayMs: 0,
  audio: DEFAULT_AUDIO_EFFECTS,
};

export function clientCapabilities() {
  const probe = document.createElement('video');
  const can = (type: string) => probe.canPlayType(type) !== '';
  const mse = (type: string) =>
    typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported(type);
  return {
    h264: can('video/mp4; codecs="avc1.640028"') || mse('video/mp4; codecs="avc1.640028"'),
    hevc: can('video/mp4; codecs="hvc1.1.6.L93.B0"') || mse('video/mp4; codecs="hvc1.1.6.L93.B0"'),
    vp9: can('video/webm; codecs="vp9"'),
    av1: can('video/mp4; codecs="av01.0.05M.08"'),
    aac: can('audio/mp4; codecs="mp4a.40.2"'),
    opus: can('audio/webm; codecs="opus"'),
    mp3: can('audio/mpeg'),
    flac: can('audio/flac'),
    mp4Container: can('video/mp4'),
    webmContainer: can('video/webm'),
  };
}
