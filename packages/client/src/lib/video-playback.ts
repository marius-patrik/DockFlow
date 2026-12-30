/**
 * Video playback-controls engine (VLC parity §5/§6, slice 9): pure
 * decisions the panel applies to the <video> element / server session —
 * rate ladder, jumps, frame stepping, go-to-time parsing, A–B loop,
 * time display, buffered ranges, per-file preferences, subtitle
 * delay/fps resync maths, end-of-media and mid-stream retry policy.
 * No DOM, no React: unit-tested directly.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export const RATE_PRESETS = [
  0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 8, 16, 31.25,
] as const;
export const MIN_RATE = 0.1;
export const MAX_RATE = 31.25;
export interface JumpConfig {
  shortSec: number;
  mediumSec: number;
  longSec: number;
}
export const DEFAULT_JUMPS: JumpConfig = { shortSec: 10, mediumSec: 60, longSec: 300 };
export interface ChapterMark {
  startSec: number;
  endSec: number;
  title: string | null;
}
export type TimeDisplayMode = 'elapsed' | 'remaining' | 'total';
export interface AbLoop {
  aSec: number | null;
  bSec: number | null;
  /** Remaining repeats; null = repeat forever. */
  repeatsLeft: number | null;
}
export const EMPTY_AB_LOOP: AbLoop = { aSec: null, bSec: null, repeatsLeft: null };
export type AbLoopAction =
  | { kind: 'none'; loop: AbLoop }
  | { kind: 'seek-a'; loop: AbLoop }
  | { kind: 'finished'; loop: AbLoop };
export interface BufferedRange {
  startSec: number;
  endSec: number;
}
export interface FilePlaybackPrefs {
  rate?: number | undefined;
  volume?: number | undefined;
  muted?: boolean | undefined;
  audioDelayMs?: number | undefined;
  subtitleDelayMs?: number | undefined;
  subtitleFpsFrom?: number | undefined;
  subtitleFpsTo?: number | undefined;
}
export type PlaybackPrefsStore = Record<string, FilePlaybackPrefs>;
export const MAX_PREF_ENTRIES = 200;
export const SUBTITLE_FPS_PRESETS = [23.976, 24, 25, 29.97, 30] as const;
export type EndBehaviour = 'next' | 'loop' | 'stop' | 'library';
export type EndAction = 'next' | 'restart' | 'stop' | 'library' | 'none';
export interface OsdState {
  text: string;
  shownAtMs: number;
  durationMs: number;
}
