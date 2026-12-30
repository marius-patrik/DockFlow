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

export interface FrameExtractionPlan {
  mode: FrameExtractionMode;
  /** Timestamps to render for burst/interval; empty for scene mode. */
  positionsSec: number[];
  /** Scene-change threshold 0..1 for scene mode. */
  sceneThreshold: number;
  maxFrames: number;
}
