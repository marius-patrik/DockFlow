/**
 * Video slice 7 (.agents/notes/plans/video-player.md §9.7, parity §32 "and
 * more"): pure logic for transcript/search, dual subtitles, scene
 * chapters, skip intro/credits, loudness/dialogue, clip export,
 * storage pruning, duplicate detection and playback analytics.
 * Server procedures in packages/server/src/video-more.ts run ffmpeg; everything
 * decidable without I/O lives here and is unit-tested.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

// ------------------------------------------------------------- cues --

export interface Cue {
  startSec: number;
  endSec: number;
  text: string;
}
export interface TranscriptHit extends Cue {
  index: number;
}
export interface SceneChapter {
  startSec: number;
  endSec: number;
  title: string;
}
// ------------------------------------------------------ skip segments --

export interface SkipSegment {
  kind: 'intro' | 'credits' | 'recap';
  startSec: number;
  endSec: number;
  source: 'chapter' | 'heuristic';
}
export const SKIP_PATTERNS: Array<{ kind: SkipSegment['kind']; pattern: RegExp }> = [
  { kind: 'intro', pattern: /\b(intro|opening|title sequence|theme)\b/i },
  { kind: 'recap', pattern: /\b(recap|previously on)\b/i },
  { kind: 'credits', pattern: /\b(credits|ending|outro|end titles)\b/i },
];
// ------------------------------------------------- loudness/dialogue --

export interface Loudness {
  integratedLufs: number;
  truePeakDbtp: number;
  loudnessRangeLu: number;
  thresholdLufs: number;
}
export type LoudnessTarget = 'broadcast' | 'streaming' | 'podcast';
export const LOUDNESS_TARGETS: Record<LoudnessTarget, number> = {
  broadcast: -23, // EBU R128
  streaming: -14,
  podcast: -16,
};
// ------------------------------------------------------------ clips --

export type ClipFormat = 'gif' | 'webp' | 'mp4';
export interface ClipRequest {
  startSec: number;
  endSec: number;
  format: ClipFormat;
  width: number;
  fps: number;
  caption: string | null;
}
// ---------------------------------------------------------- storage --

export interface StorageEntry {
  path: string;
  sizeBytes: number;
  modifiedMs: number;
  /** Cache entries are prunable; outputs are user files and never auto-deleted. */
  kind: 'cache' | 'output';
}
export interface PrunePlan {
  delete: StorageEntry[];
  freedBytes: number;
  remainingBytes: number;
}
// ------------------------------------------------------- duplicates --

export interface LibraryItemLite {
  path: string;
  title: string;
  durationSec: number | null;
  sizeBytes: number;
  height: number | null;
}
export interface DuplicateGroup {
  title: string;
  items: LibraryItemLite[];
  /** Best encode first (height, then size); the rest are upgrade candidates. */
  bestPath: string;
}
// -------------------------------------------------------- analytics --

export interface WatchItemLite {
  title: string;
  durationSec: number | null;
  positionSec: number;
  playCount: number;
  watched: boolean;
}
export interface PlaybackAnalytics {
  items: number;
  started: number;
  completed: number;
  completionRate: number;
  estimatedWatchedSec: number;
  totalPlays: number;
  mostReplayed: Array<{ title: string; playCount: number }>;
}
