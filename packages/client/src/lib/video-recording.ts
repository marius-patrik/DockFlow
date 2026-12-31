/* ---------------- Timeshift buffer ---------------- */

export interface TimeshiftConfig {
  /** Rolling window kept on disk, seconds. */
  windowSec: number;
  /** Segment length, seconds. */
  segmentSec: number;
}

export interface TimeshiftSegment {
  name: string;
  /** Seconds from buffer start to this segment's start. */
  startSec: number;
  durationSec: number;
  sizeBytes: number;
}

export interface TimeshiftBufferStats {
  segmentCount: number;
  bufferedSec: number;
  sizeBytes: number;
  /** Oldest seekable offset behind the live edge, seconds. */
  maxBehindLiveSec: number;
}

/* ---------------- Custom profile validation ---------------- */

export const CONTAINER_VIDEO: Record<string, string[]> = {
  mp4: ['libx264', 'libx265', 'mpeg4', 'mjpeg', 'copy'],
  mov: ['libx264', 'libx265', 'mpeg4', 'mjpeg', 'prores_ks', 'copy'],
  mkv: [
    'libx264',
    'libx265',
    'libsvtav1',
    'libvpx-vp9',
    'libvpx',
    'mpeg4',
    'mpeg2video',
    'mjpeg',
    'prores_ks',
    'copy',
  ],
  webm: ['libvpx-vp9', 'libvpx', 'libsvtav1', 'copy'],
  ts: ['libx264', 'libx265', 'mpeg2video', 'copy'],
  mpg: ['mpeg2video', 'mpeg4', 'copy'],
  avi: ['mpeg4', 'mjpeg', 'libx264', 'copy'],
  flv: ['libx264', 'copy'],
  ogg: ['libvpx', 'copy'],
  gif: ['gif'],
  wav: [],
  mp3: [],
  flac: [],
  opus: [],
  h264: ['libx264', 'copy'],
};

export const CONTAINER_AUDIO: Record<string, string[]> = {
  mp4: ['aac', 'ac3', 'alac', 'copy'],
  mov: ['aac', 'ac3', 'alac', 'pcm_s16le', 'copy'],
  mkv: ['aac', 'libopus', 'libvorbis', 'libmp3lame', 'flac', 'ac3', 'pcm_s16le', 'alac', 'copy'],
  webm: ['libopus', 'libvorbis', 'copy'],
  ts: ['aac', 'ac3', 'libmp3lame', 'copy'],
  mpg: ['libmp3lame', 'ac3', 'copy'],
  avi: ['libmp3lame', 'ac3', 'pcm_s16le', 'copy'],
  flv: ['aac', 'libmp3lame', 'copy'],
  ogg: ['libvorbis', 'libopus', 'flac', 'copy'],
  gif: [],
  wav: ['pcm_s16le', 'copy'],
  mp3: ['libmp3lame', 'copy'],
  flac: ['flac', 'copy'],
  opus: ['libopus', 'copy'],
  h264: [],
};

export interface CustomProfileValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/* ---------------- Logo / bitmap burn-in overlays ---------------- */

export type LogoPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';

export const LOGO_POSITIONS: LogoPosition[] = [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'center',
];
