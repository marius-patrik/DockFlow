import { expandFilenamePattern } from './video-preferences';

/**
 * Video slice 17 (parity §18 Snapshot & Frame Capture): pure snapshot
 * planning — option normalisation, output dimensions, sequential
 * naming, burst / interval / scene extraction plans. The server
 * renders frames with ffmpeg; this module decides exactly what it
 * renders so panel, server and agents (auto-MCP) agree.
 */

export const SNAPSHOT_FORMATS = ['jpeg', 'png'] as const;
export type SnapshotFormat = (typeof SNAPSHOT_FORMATS)[number];
export const SNAPSHOT_RESOLUTIONS = ['original', 'display'] as const;
export type SnapshotResolution = (typeof SNAPSHOT_RESOLUTIONS)[number];
export const FRAME_EXTRACTION_MODES = ['burst', 'interval', 'scene'] as const;
export type FrameExtractionMode = (typeof FRAME_EXTRACTION_MODES)[number];

export interface SnapshotOptions {
  format: SnapshotFormat;
  /** Burn the active subtitle track into the frame. */
  includeSubtitles: boolean;
  /** Apply colour adjustments + effect filters (off = clean frame). */
  includeAdjustments: boolean;
  /** Apply crop / rotation / flip geometry (off = full source frame). */
  includeCrop: boolean;
  resolution: SnapshotResolution;
  /** Display size in CSS pixels when resolution is 'display'. */
  displayWidth: number;
  displayHeight: number;
}

export const DEFAULT_SNAPSHOT_OPTIONS: SnapshotOptions = {
  format: 'jpeg',
  includeSubtitles: false,
  includeAdjustments: true,
  includeCrop: true,
  resolution: 'original',
  displayWidth: 1280,
  displayHeight: 720,
};

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function normalizeSnapshotOptions(input: unknown): SnapshotOptions {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    format: raw.format === 'png' ? 'png' : 'jpeg',
    includeSubtitles: raw.includeSubtitles === true,
    includeAdjustments: raw.includeAdjustments !== false,
    includeCrop: raw.includeCrop !== false,
    resolution: raw.resolution === 'display' ? 'display' : 'original',
    displayWidth: Math.round(clamp(raw.displayWidth, 16, 7680, 1280)),
    displayHeight: Math.round(clamp(raw.displayHeight, 16, 4320, 720)),
  };
}

export function snapshotExtension(format: SnapshotFormat): string {
  return format === 'png' ? 'png' : 'jpg';
}

const even = (value: number): number => Math.max(2, Math.round(value / 2) * 2);

/**
 * Output pixel size for a snapshot. 'original' keeps the (possibly
 * cropped) source size; 'display' scales to the displayed size,
 * preserving the source aspect inside the display box so the frame
 * is never stretched. Both dimensions are even for encoder safety.
 */
export function snapshotDimensions(
  sourceWidth: number,
  sourceHeight: number,
  options: SnapshotOptions,
): { width: number; height: number; scaleFilter: string | null } {
  const width = Math.max(2, Math.round(sourceWidth) || 2);
  const height = Math.max(2, Math.round(sourceHeight) || 2);
  if (options.resolution === 'original') {
    return { width, height, scaleFilter: null };
  }
  const scale = Math.min(options.displayWidth / width, options.displayHeight / height);
  const outWidth = even(width * scale);
  const outHeight = even(height * scale);
  return {
    width: outWidth,
    height: outHeight,
    scaleFilter:
      outWidth === width && outHeight === height
        ? null
        : `scale=${outWidth}:${outHeight}:flags=lanczos`,
  };
}

/**
 * Sequential snapshot filename: expand the pattern, and when the
 * name already exists in the save folder bump {seq} until free —
 * VLC-style sequential naming that never overwrites. A pattern
 * without {seq} gets a -2/-3 suffix on collision instead.
 */
export function sequentialSnapshotName(
  pattern: string,
  tokens: { title: string; positionSec: number; date?: Date },
  format: SnapshotFormat,
  existingNames: Iterable<string>,
): string {
  const existing = new Set([...existingNames].map((name) => name.toLowerCase()));
  const extension = snapshotExtension(format);
  for (let sequence = 1; sequence <= 9999; sequence++) {
    const base = expandFilenamePattern(pattern, { ...tokens, sequence });
    const candidate = pattern.includes('{seq}')
      ? `${base}.${extension}`
      : sequence === 1
        ? `${base}.${extension}`
        : `${base}-${sequence}.${extension}`;
    if (!existing.has(candidate.toLowerCase())) return candidate;
  }
  return `${expandFilenamePattern(pattern, { ...tokens, sequence: 9999 })}-${Date.now()}.${extension}`;
}

export interface FrameExtractionPlan {
  mode: FrameExtractionMode;
  /** Timestamps to render for burst/interval; empty for scene mode. */
  positionsSec: number[];
  /** Scene-change threshold 0..1 for scene mode. */
  sceneThreshold: number;
  maxFrames: number;
}

/**
 * Burst (N frames from a start point, fixed step), interval (every
 * N seconds across a range) and scene (ffmpeg scene detection)
 * extraction plans. Positions are clamped inside the duration and
 * capped so one request cannot render unbounded frames.
 */
export function planFrameExtraction(input: {
  mode: FrameExtractionMode;
  startSec?: number | undefined;
  endSec?: number | null | undefined;
  durationSec?: number | null | undefined;
  count?: number | undefined;
  intervalSec?: number | undefined;
  sceneThreshold?: number | undefined;
}): FrameExtractionPlan {
  const duration =
    input.durationSec && Number.isFinite(input.durationSec) && input.durationSec > 0
      ? input.durationSec
      : null;
  const start = clamp(input.startSec, 0, duration ?? 7 * 24 * 3600, 0);
  // A frame at exactly EOF does not exist; stay one step inside.
  const lastFrame = duration ? Math.max(start, duration - 0.05) : null;
  const end = Math.max(
    start,
    clamp(input.endSec ?? lastFrame ?? start, start, lastFrame ?? 7 * 24 * 3600, start),
  );
  const maxFrames = 120;
  if (input.mode === 'scene') {
    return {
      mode: 'scene',
      positionsSec: [],
      sceneThreshold: clamp(input.sceneThreshold, 0.05, 0.95, 0.4),
      maxFrames,
    };
  }
  if (input.mode === 'interval') {
    const every = clamp(input.intervalSec, 0.5, 3600, 10);
    const positions: number[] = [];
    for (let at = start; at <= end && positions.length < maxFrames; at += every) {
      positions.push(Math.round(at * 1000) / 1000);
    }
    return { mode: 'interval', positionsSec: positions, sceneThreshold: 0.4, maxFrames };
  }
  const count = Math.round(clamp(input.count, 1, 60, 5));
  const step = clamp(input.intervalSec, 0.04, 60, 1);
  const positions = Array.from(
    { length: count },
    (_, index) => Math.round(Math.min(start + index * step, end) * 1000) / 1000,
  ).filter((at, index, all) => index === 0 || at > (all[index - 1] ?? -1));
  return { mode: 'burst', positionsSec: positions, sceneThreshold: 0.4, maxFrames };
}

/** Human readout for the preview toast / gallery. */
export function describeSnapshot(input: {
  fileName: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
  positionSec: number;
}): string {
  const parts = [input.fileName];
  if (input.width && input.height) parts.push(`${input.width}×${input.height}`);
  if (input.bytes) {
    parts.push(
      input.bytes >= 1024 * 1024
        ? `${(input.bytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(input.bytes / 1024))} kB`,
    );
  }
  const total = Math.max(0, Math.floor(input.positionSec));
  const clock = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  parts.push(`at ${clock}`);
  return parts.join(' · ');
}
