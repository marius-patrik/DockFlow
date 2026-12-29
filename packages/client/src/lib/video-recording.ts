/** Video slice 18 pure logic: timeshift buffer maths, recording
 * filename patterns, custom convert-profile validation and logo /
 * bitmap-subtitle overlay filter construction. Server executes;
 * this module only decides (typed parameters, never shell strings). */
import type { ConvertProfile } from './video-convert';
import { expandFilenamePattern } from './video-preferences';

/* ---------------- Timeshift buffer ---------------- */

export interface TimeshiftConfig {
  /** Rolling window kept on disk, seconds. */
  windowSec: number;
  /** Segment length, seconds. */
  segmentSec: number;
}

export function normalizeTimeshiftConfig(input: {
  windowSec?: number | null;
  segmentSec?: number | null;
}): TimeshiftConfig {
  const clamp = (value: number | null | undefined, min: number, max: number, fallback: number) =>
    value == null || !Number.isFinite(value)
      ? fallback
      : Math.min(max, Math.max(min, Math.round(value)));
  return {
    windowSec: clamp(input.windowSec, 60, 4 * 3600, 1800),
    segmentSec: clamp(input.segmentSec, 2, 10, 4),
  };
}

/** Segment files the ring keeps (window + one in-flight segment). */
export function timeshiftSegmentWrap(config: TimeshiftConfig): number {
  return Math.ceil(config.windowSec / config.segmentSec) + 1;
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

export function timeshiftBufferStats(segments: TimeshiftSegment[]): TimeshiftBufferStats {
  const bufferedSec = segments.reduce((sum, s) => sum + s.durationSec, 0);
  return {
    segmentCount: segments.length,
    bufferedSec,
    sizeBytes: segments.reduce((sum, s) => sum + s.sizeBytes, 0),
    maxBehindLiveSec: Math.max(0, bufferedSec),
  };
}

/** Clamp a requested "seconds behind live" into the buffered window.
 * 0 = live edge. Returns null when nothing is buffered yet. */
export function clampBehindLive(requestedSec: number, stats: TimeshiftBufferStats): number | null {
  if (stats.segmentCount === 0) return null;
  if (!Number.isFinite(requestedSec)) return 0;
  return Math.min(stats.maxBehindLiveSec, Math.max(0, requestedSec));
}

/** Segments covering [behindLiveSec ago, live edge] for export, in
 * playback order. Whole segments only (stream-copy export). */
export function timeshiftExportSegments(
  segments: TimeshiftSegment[],
  behindLiveSec: number,
): TimeshiftSegment[] {
  if (segments.length === 0) return [];
  const total = segments.reduce((sum, s) => sum + s.durationSec, 0);
  const from = Math.max(0, total - Math.max(0, behindLiveSec));
  return segments.filter((s) => s.startSec + s.durationSec > from);
}

/** Human readout: "12:34 buffered · 48.2 MB · up to 12:34 behind live". */
export function describeTimeshiftBuffer(stats: TimeshiftBufferStats): string {
  const clock = (sec: number) => {
    const whole = Math.floor(sec);
    const h = Math.floor(whole / 3600);
    const m = Math.floor((whole % 3600) / 60);
    const s = whole % 60;
    const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
    return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
  };
  const mb = (stats.sizeBytes / 1_000_000).toFixed(1);
  return `${clock(stats.bufferedSec)} buffered · ${mb} MB · up to ${clock(stats.maxBehindLiveSec)} behind live`;
}

/* ---------------- Recording filename pattern ---------------- */

/** Recording file stem from the §17 pattern ({title} {date} {time}
 * {seq}); falls back to the stock timestamped name when the pattern
 * expands to nothing. */
export function recordingFileStem(input: {
  pattern: string;
  title: string;
  sequence?: number;
  now?: Date;
}): string {
  // {time} is the wall clock here (snapshot patterns use position).
  const now = input.now ?? new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const clock = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const stem = expandFilenamePattern(
    (input.pattern || '{title}-{date}-{time}').replaceAll('{time}', clock),
    { title: input.title, sequence: input.sequence ?? 1, now },
  );
  return stem || 'recording';
}

/* ---------------- Custom profile validation ---------------- */

const CONTAINER_VIDEO: Record<string, string[]> = {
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
const CONTAINER_AUDIO: Record<string, string[]> = {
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

/** Container/codec compatibility for the custom-profile editor and
 * the server gate (same rules both sides). */
export function validateCustomProfile(profile: {
  container: string;
  videoCodec: string | null;
  audioCodec: string | null;
  crf: number | null;
  videoBitrateKbps: number | null;
  audioBitrateKbps: number | null;
  maxHeight: number | null;
  fps: number | null;
  faststart: boolean;
}): CustomProfileValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const videoAllowed = CONTAINER_VIDEO[profile.container];
  const audioAllowed = CONTAINER_AUDIO[profile.container];
  if (!videoAllowed || !audioAllowed) {
    errors.push(`Unknown container: ${profile.container}`);
    return { ok: false, errors, warnings };
  }
  if (profile.videoCodec && !videoAllowed.includes(profile.videoCodec))
    errors.push(
      videoAllowed.length === 0
        ? `${profile.container} is audio-only; remove the video codec`
        : `${profile.videoCodec} cannot go into ${profile.container} (allowed: ${videoAllowed.join(', ')})`,
    );
  if (profile.audioCodec && !audioAllowed.includes(profile.audioCodec))
    errors.push(
      audioAllowed.length === 0
        ? `${profile.container} carries no audio; remove the audio codec`
        : `${profile.audioCodec} cannot go into ${profile.container} (allowed: ${audioAllowed.join(', ')})`,
    );
  if (!profile.videoCodec && !profile.audioCodec)
    errors.push('Pick at least a video or an audio codec');
  if (
    profile.videoCodec === 'copy' &&
    (profile.crf !== null || profile.maxHeight !== null || profile.fps !== null)
  )
    warnings.push('Stream copy ignores CRF, scale and fps');
  if (profile.videoCodec && profile.videoCodec !== 'copy' && profile.videoCodec !== 'gif') {
    if (profile.crf === null && !profile.videoBitrateKbps)
      warnings.push('No CRF or video bitrate: encoder default quality applies');
    if (profile.crf !== null && profile.videoBitrateKbps)
      warnings.push('CRF + bitrate cap: bitrate acts as a ceiling');
  }
  if (profile.faststart && profile.container !== 'mp4' && profile.container !== 'mov')
    warnings.push('Faststart only applies to MP4/MOV');
  if (profile.container === 'gif' && profile.fps === null)
    warnings.push('GIF without fps uses the source frame rate (large files)');
  return { ok: errors.length === 0, errors, warnings };
}

/** Rough output-size estimate for the convert dialog, bytes. Null
 * when neither bitrate nor a CRF heuristic can size it. */
export function estimateConvertBytes(input: {
  profile: Pick<
    ConvertProfile,
    'videoCodec' | 'videoBitrateKbps' | 'audioBitrateKbps' | 'crf' | 'maxHeight'
  >;
  durationSec: number | null;
  sourceHeight?: number | null;
}): number | null {
  if (!input.durationSec || input.durationSec <= 0) return null;
  const audioKbps = input.profile.audioBitrateKbps ?? 0;
  let videoKbps = input.profile.videoBitrateKbps ?? 0;
  if (!videoKbps && input.profile.videoCodec && input.profile.videoCodec !== 'copy') {
    // CRF heuristic at the capped height (very rough, labelled as such).
    const height = Math.min(input.profile.maxHeight ?? input.sourceHeight ?? 1080, 2160);
    const crf = input.profile.crf ?? 23;
    videoKbps = Math.round((height / 1080) ** 2 * 6000 * 2 ** ((23 - crf) / 6));
  }
  if (!videoKbps && !audioKbps) return null;
  return Math.round(((videoKbps + audioKbps) * 1000 * input.durationSec) / 8);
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

export function logoOverlayXY(position: LogoPosition, margin = 16): { x: string; y: string } {
  switch (position) {
    case 'top-left':
      return { x: String(margin), y: String(margin) };
    case 'top-right':
      return { x: `W-w-${margin}`, y: String(margin) };
    case 'bottom-left':
      return { x: String(margin), y: `H-h-${margin}` };
    case 'center':
      return { x: '(W-w)/2', y: '(H-h)/2' };
    default:
      return { x: `W-w-${margin}`, y: `H-h-${margin}` };
  }
}

/** filter_complex graph compositing, in order: base video filters
 * (already a comma chain, may be empty), bitmap-subtitle overlay,
 * logo overlay. Input 0 is the source; input 1 (when present) is the
 * looped logo image. Output label is [vout]. */
export function buildOverlayFilterComplex(input: {
  baseFilters: string[];
  bitmapSubtitleStream: number | null;
  logo: { position: LogoPosition; opacity: number; scalePct: number } | null;
}): string {
  const parts: string[] = [];
  let current = '0:v';
  if (input.baseFilters.length > 0) {
    parts.push(`[${current}]${input.baseFilters.join(',')}[base]`);
    current = 'base';
  }
  if (input.bitmapSubtitleStream !== null) {
    parts.push(`[${current}][0:${input.bitmapSubtitleStream}]overlay=(W-w)/2:H-h-24[subbed]`);
    current = 'subbed';
  }
  if (input.logo) {
    const opacity = Math.min(1, Math.max(0.05, input.logo.opacity));
    const scale = Math.min(100, Math.max(2, Math.round(input.logo.scalePct)));
    parts.push(
      `[1:v]scale=iw*${scale}/100:-1,format=rgba,colorchannelmixer=aa=${opacity.toFixed(2)}[logo]`,
    );
    const { x, y } = logoOverlayXY(input.logo.position);
    parts.push(`[${current}][logo]overlay=${x}:${y}:shortest=1[withlogo]`);
    current = 'withlogo';
  }
  if (current !== 'vout') parts.push(`[${current}]null[vout]`);
  return parts.join(';');
}
