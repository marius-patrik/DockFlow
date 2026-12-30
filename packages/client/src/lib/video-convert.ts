import type { EncodingOptions } from './video-encoding';
import type { LogoPosition } from './video-recording';

export interface ConvertProfile {
  id: string;
  label: string;
  container: string; // extension without dot
  videoCodec: string | null; // ffmpeg encoder, 'copy', null = none
  audioCodec: string | null;
  crf: number | null;
  videoBitrateKbps: number | null;
  audioBitrateKbps: number | null;
  maxHeight: number | null;
  fps: number | null;
  preset: string | null;
  faststart: boolean;
}

export const CONVERT_PROFILES: ConvertProfile[] = [
  {
    id: 'mp4-h264',
    label: 'MP4 · H.264 + AAC',
    container: 'mp4',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    crf: 20,
    videoBitrateKbps: null,
    audioBitrateKbps: 192,
    maxHeight: null,
    fps: null,
    preset: 'medium',
    faststart: true,
  },
  {
    id: 'mp4-h264-720',
    label: 'MP4 · H.264 720p',
    container: 'mp4',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    crf: 21,
    videoBitrateKbps: null,
    audioBitrateKbps: 160,
    maxHeight: 720,
    fps: null,
    preset: 'medium',
    faststart: true,
  },
  {
    id: 'mkv-h265',
    label: 'MKV · H.265 + Opus',
    container: 'mkv',
    videoCodec: 'libx265',
    audioCodec: 'libopus',
    crf: 24,
    videoBitrateKbps: null,
    audioBitrateKbps: 128,
    maxHeight: null,
    fps: null,
    preset: 'medium',
    faststart: false,
  },
  {
    id: 'webm-vp9',
    label: 'WebM · VP9 + Opus',
    container: 'webm',
    videoCodec: 'libvpx-vp9',
    audioCodec: 'libopus',
    crf: 31,
    videoBitrateKbps: 0,
    audioBitrateKbps: 128,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: false,
  },
  {
    id: 'webm-av1',
    label: 'WebM · AV1 + Opus',
    container: 'webm',
    videoCodec: 'libsvtav1',
    audioCodec: 'libopus',
    crf: 32,
    videoBitrateKbps: null,
    audioBitrateKbps: 128,
    maxHeight: null,
    fps: null,
    preset: '8',
    faststart: false,
  },
  {
    id: 'remux-mkv',
    label: 'MKV · remux (stream copy)',
    container: 'mkv',
    videoCodec: 'copy',
    audioCodec: 'copy',
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: false,
  },
  {
    id: 'remux-mp4',
    label: 'MP4 · remux (stream copy)',
    container: 'mp4',
    videoCodec: 'copy',
    audioCodec: 'copy',
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: true,
  },
  {
    id: 'mp3',
    label: 'MP3 · audio only',
    container: 'mp3',
    videoCodec: null,
    audioCodec: 'libmp3lame',
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: 320,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: false,
  },
  {
    id: 'flac',
    label: 'FLAC · audio only',
    container: 'flac',
    videoCodec: null,
    audioCodec: 'flac',
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: false,
  },
  {
    id: 'opus',
    label: 'Opus · audio only',
    container: 'opus',
    videoCodec: null,
    audioCodec: 'libopus',
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: 160,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: false,
  },
  {
    id: 'gif',
    label: 'GIF · 12 fps 480p',
    container: 'gif',
    videoCodec: 'gif',
    audioCodec: null,
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: 480,
    fps: 12,
    preset: null,
    faststart: false,
  },
  {
    id: 'ts-h264',
    label: 'MPEG-TS · H.264 + AAC',
    container: 'ts',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    crf: 20,
    videoBitrateKbps: null,
    audioBitrateKbps: 192,
    maxHeight: null,
    fps: null,
    preset: 'veryfast',
    faststart: false,
  },
  {
    id: 'raw-h264',
    label: 'Raw H.264 elementary stream',
    container: 'h264',
    videoCodec: 'libx264',
    audioCodec: null,
    crf: 20,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: null,
    fps: null,
    preset: 'medium',
    faststart: false,
  },
];

export interface ConvertOptions extends EncodingOptions {
  startSec?: number | null;
  endSec?: number | null;
  audioStream?: number | null;
  subtitleStream?: number | null; // keep as track when container allows
  burnSubtitle?: number | null; // burn text/bitmap sub (needs re-encode)
  watermarkText?: string | null;
  loudnessNormalize?: boolean;
  twoPass?: boolean;
  keepMetadata?: boolean;
  scaleHeight?: number | null;
  crop?: { w: number; h: number; x: number; y: number } | null;
  padHeight?: number | null;
  /** Absolute stream index of a bitmap subtitle to overlay-burn. */
  burnBitmapSubtitle?: number | null;
  /** Workspace logo image composited over the video (slice 18). */
  logo?: { path: string; position: LogoPosition; opacity: number; scalePct: number } | null;
}

export const SOUT_SCHEMES = ['rtmp', 'rtmps', 'srt', 'udp', 'rtp'] as const;
