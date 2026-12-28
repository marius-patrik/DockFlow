/**
 * Video server (docs/plans/video-player.md): ffprobe probing, pipeline
 * decision, ffmpeg HLS segment cache, snapshots/storyboard, tRPC router
 * and the plain-HTTP streaming surface. Implementation is split one
 * function per file under ./video/; this barrel keeps the public API.
 *
 * Video slice 1 (docs/plans/video-player.md): server probes with ffprobe,
 * decides direct / remux / audio-transcode / transcode from the client's
 * decode capabilities, and prepares every byte the client decodes —
 * Range-served file for direct play, ffmpeg HLS (fMP4) segment cache for
 * remux/transcode, WebVTT conversion + original ASS extraction for
 * subtitles (JASSUB renders ASS client-side). Every procedure is
 * auto-projected as an MCP tool (ADR-0028); file sources are host-gated.
 *
 * Engine choice (researched, Patrik approved 2026-12-27): Shaka Player
 * over hls.js — one engine for HLS + DASH + multi-DRM + offline, where
 * hls.js is HLS-only and would force a second engine later; JASSUB
 * (libass WASM, the mpv renderer) over ass.js — main-thread ass.js
 * collapses on heavy ASS typesetting. System ffmpeg now, binary path
 * env-configurable so jellyfin-ffmpeg drops in when a GPU host exists.
 */

export { audioDelayFilter } from './video/audio-delay-filter';
export { decidePipeline } from './video/decide-pipeline';
export { filterChain, videoFilterGraph } from './video/filter-chain';
export { handleVideoRequest } from './video/http-handler';
export { isBitmapSubtitle } from './video/is-bitmap-subtitle';
export { ladderFor } from './video/ladder-for';
export { probeFile } from './video/probe-file';
export { videoRouter } from './video/router';
export { ensureSegments } from './video/segments';
export {
  extractFrames,
  type SnapshotRequest,
  type SnapshotResult,
  saveSnapshotToFolder,
  snapshotFrame,
  storyboard,
  takeSnapshot,
} from './video/snapshot';
export {
  DEFAULT_VIDEO_OPTIONS,
  type PipelineKind,
  type Rendition,
  type VideoAdjustments,
  type VideoOptions,
  type VideoProbe,
  type VideoStreamInfo,
} from './video/video-types';
