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

export function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.min(MAX_RATE, Math.max(MIN_RATE, rate));
}

/** Fine rate step (±0.1, VLC [ ] behaviour), snapped to one decimal. */
export function stepRate(rate: number, direction: 1 | -1): number {
  return clampRate(Math.round((clampRate(rate) + direction * 0.1) * 10) / 10);
}

/** Next preset above/below the current rate (wraps at the ends). */
export function presetRate(rate: number, direction: 1 | -1): number {
  const current = clampRate(rate);
  if (direction > 0) {
    return RATE_PRESETS.find((preset) => preset > current + 1e-9) ?? RATE_PRESETS[0];
  }
  return (
    [...RATE_PRESETS].reverse().find((preset) => preset < current - 1e-9) ??
    RATE_PRESETS[RATE_PRESETS.length - 1] ??
    0
  );
}

export interface JumpConfig {
  shortSec: number;
  mediumSec: number;
  longSec: number;
}
export const DEFAULT_JUMPS: JumpConfig = { shortSec: 10, mediumSec: 60, longSec: 300 };

export function normalizeJumps(input: Partial<JumpConfig> | null | undefined): JumpConfig {
  const clamp = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(3600, Math.max(1, Math.round(value)))
      : fallback;
  return {
    shortSec: clamp(input?.shortSec, DEFAULT_JUMPS.shortSec),
    mediumSec: clamp(input?.mediumSec, DEFAULT_JUMPS.mediumSec),
    longSec: clamp(input?.longSec, DEFAULT_JUMPS.longSec),
  };
}

/** Seek target clamped into [0, duration]; unknown duration clamps at 0. */
export function clampSeek(positionSec: number, durationSec: number): number {
  if (!Number.isFinite(positionSec)) return 0;
  const upper = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : Infinity;
  return Math.min(upper, Math.max(0, positionSec));
}

export function jumpTarget(positionSec: number, deltaSec: number, durationSec: number): number {
  return clampSeek(positionSec + deltaSec, durationSec);
}

/** One frame forward/back at the stream fps (24 assumed when unknown). */
export function frameStepTarget(
  positionSec: number,
  fps: number | null,
  direction: 1 | -1,
  durationSec: number,
): number {
  const rate = fps && Number.isFinite(fps) && fps > 0 && fps <= 240 ? fps : 24;
  // Land mid-frame so the displayed frame is unambiguous after seeking.
  const frame = Math.round(positionSec * rate) + direction;
  return clampSeek((frame + 0.5) / rate, durationSec);
}

export interface ChapterMark {
  startSec: number;
  endSec: number;
  title: string | null;
}

/**
 * Go-to-time input: `90`, `1:30`, `1:02:03.5`, `50%`, `chapter 3`,
 * `#3`, or a chapter title fragment. Returns seconds or null.
 */
export function parseGoToTime(
  input: string,
  durationSec: number,
  chapters: ChapterMark[] = [],
): number | null {
  const text = input.trim().toLowerCase();
  if (!text) return null;
  const chapterMatch = /^(?:chapter|#)\s*(\d+)$/.exec(text);
  if (chapterMatch) {
    const chapter = chapters[Number(chapterMatch[1]) - 1];
    return chapter ? clampSeek(chapter.startSec, durationSec) : null;
  }
  if (text.endsWith('%')) {
    const percent = Number(text.slice(0, -1));
    if (!Number.isFinite(percent) || percent < 0 || percent > 100 || durationSec <= 0) return null;
    return (percent / 100) * durationSec;
  }
  const colon = /^(\d+)(?::([0-5]?\d))?(?::([0-5]?\d)(?:\.(\d{1,3}))?)?$/.exec(text);
  if (colon && (text.includes(':') || /^\d+(?:\.\d+)?$/.test(text))) {
    const parts = text.split(':').map(Number);
    if (parts.length > 3 || parts.some((part) => !Number.isFinite(part))) return null;
    const seconds = parts.reduce((total, part) => total * 60 + part, 0);
    return clampSeek(seconds, durationSec);
  }
  const byTitle = chapters.find((chapter) => chapter.title?.toLowerCase().includes(text));
  return byTitle ? clampSeek(byTitle.startSec, durationSec) : null;
}

/** Chapter-aware previous: restart chapter if >3 s in, else prior chapter. */
export function chapterStepTarget(
  positionSec: number,
  chapters: ChapterMark[],
  direction: 1 | -1,
): number | null {
  if (chapters.length === 0) return null;
  const sorted = [...chapters].sort((a, b) => a.startSec - b.startSec);
  if (direction > 0) {
    return sorted.find((chapter) => chapter.startSec > positionSec + 0.25)?.startSec ?? null;
  }
  const current = [...sorted].reverse().find((chapter) => chapter.startSec <= positionSec + 0.25);
  if (current && positionSec - current.startSec > 3) return current.startSec;
  const index = current ? sorted.indexOf(current) : 0;
  return sorted[Math.max(0, index - 1)]?.startSec ?? 0;
}

export type TimeDisplayMode = 'elapsed' | 'remaining' | 'total';

export function nextTimeDisplayMode(mode: TimeDisplayMode): TimeDisplayMode {
  return mode === 'elapsed' ? 'remaining' : mode === 'remaining' ? 'total' : 'elapsed';
}

export function formatPlaybackTime(sec: number, showMs = false): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const base =
    h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${m}:${String(s).padStart(2, '0')}`;
  if (!showMs) return base;
  return `${base}.${String(Math.floor((sec % 1) * 1000)).padStart(3, '0')}`;
}

export function timeDisplayLabel(
  positionSec: number,
  durationSec: number,
  mode: TimeDisplayMode,
  showMs = false,
): string {
  if (mode === 'remaining') {
    const left = Math.max(0, durationSec - positionSec);
    return `-${formatPlaybackTime(left, showMs)} / ${formatPlaybackTime(durationSec, showMs)}`;
  }
  if (mode === 'total') return formatPlaybackTime(durationSec, showMs);
  return `${formatPlaybackTime(positionSec, showMs)} / ${formatPlaybackTime(durationSec, showMs)}`;
}

export interface AbLoop {
  aSec: number | null;
  bSec: number | null;
  /** Remaining repeats; null = repeat forever. */
  repeatsLeft: number | null;
}
export const EMPTY_AB_LOOP: AbLoop = { aSec: null, bSec: null, repeatsLeft: null };

/** A → B → clear cycle (VLC L key), B must be after A. */
export function cycleAbLoop(loop: AbLoop, positionSec: number): AbLoop {
  if (loop.aSec === null) return { aSec: positionSec, bSec: null, repeatsLeft: null };
  if (loop.bSec === null) {
    if (positionSec <= loop.aSec) return { aSec: positionSec, bSec: null, repeatsLeft: null };
    return { ...loop, bSec: positionSec };
  }
  return EMPTY_AB_LOOP;
}

export type AbLoopAction =
  | { kind: 'none'; loop: AbLoop }
  | { kind: 'seek-a'; loop: AbLoop }
  | { kind: 'finished'; loop: AbLoop };

export function abLoopAction(loop: AbLoop, positionSec: number): AbLoopAction {
  if (loop.aSec === null || loop.bSec === null || positionSec < loop.bSec)
    return { kind: 'none', loop };
  if (loop.repeatsLeft === null) return { kind: 'seek-a', loop };
  if (loop.repeatsLeft > 0)
    return { kind: 'seek-a', loop: { ...loop, repeatsLeft: loop.repeatsLeft - 1 } };
  return { kind: 'finished', loop: EMPTY_AB_LOOP };
}

export interface BufferedRange {
  startSec: number;
  endSec: number;
}

/** Merge/clamp raw TimeRanges pairs into sorted display ranges. */
export function normalizeBufferedRanges(
  raw: Array<[number, number]>,
  durationSec: number,
): BufferedRange[] {
  const ranges = raw
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end > start)
    .map(([start, end]) => ({
      startSec: clampSeek(start, durationSec),
      endSec: clampSeek(end, durationSec),
    }))
    .filter((range) => range.endSec > range.startSec)
    .sort((a, b) => a.startSec - b.startSec);
  const merged: BufferedRange[] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.startSec <= last.endSec + 0.25)
      last.endSec = Math.max(last.endSec, range.endSec);
    else merged.push({ ...range });
  }
  return merged;
}

export function bufferedAheadSec(ranges: BufferedRange[], positionSec: number): number {
  const range = ranges.find(
    (candidate) => positionSec >= candidate.startSec - 0.25 && positionSec <= candidate.endSec,
  );
  return range ? Math.max(0, range.endSec - positionSec) : 0;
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
const MAX_PREF_ENTRIES = 200;

export function parsePlaybackPrefs(raw: string | null): PlaybackPrefsStore {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const store: PlaybackPrefsStore = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const prefs = value as FilePlaybackPrefs;
      store[key] = {
        ...(typeof prefs.rate === 'number' ? { rate: clampRate(prefs.rate) } : {}),
        ...(typeof prefs.volume === 'number'
          ? { volume: Math.min(1, Math.max(0, prefs.volume)) }
          : {}),
        ...(typeof prefs.muted === 'boolean' ? { muted: prefs.muted } : {}),
        ...(typeof prefs.audioDelayMs === 'number'
          ? { audioDelayMs: clampDelayMs(prefs.audioDelayMs) }
          : {}),
        ...(typeof prefs.subtitleDelayMs === 'number'
          ? { subtitleDelayMs: clampDelayMs(prefs.subtitleDelayMs) }
          : {}),
        ...(typeof prefs.subtitleFpsFrom === 'number'
          ? { subtitleFpsFrom: prefs.subtitleFpsFrom }
          : {}),
        ...(typeof prefs.subtitleFpsTo === 'number' ? { subtitleFpsTo: prefs.subtitleFpsTo } : {}),
      };
    }
    return store;
  } catch (error) {
    ignoreCaughtError(
      'parse playback prefs',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return {};
  }
}

export function clampDelayMs(ms: number): number {
  if (!Number.isFinite(ms)) return 0;
  return Math.min(60_000, Math.max(-60_000, Math.round(ms)));
}

/** Merge prefs for one file, evicting oldest entries past the cap. */
export function withFilePrefs(
  store: PlaybackPrefsStore,
  key: string,
  patch: FilePlaybackPrefs,
): PlaybackPrefsStore {
  const next: PlaybackPrefsStore = { ...store, [key]: { ...store[key], ...patch } };
  const keys = Object.keys(next);
  for (const stale of keys.slice(0, Math.max(0, keys.length - MAX_PREF_ENTRIES)))
    delete next[stale];
  return next;
}

/**
 * Subtitle cue time under delay + fps resync: a cue authored for
 * `fpsFrom` shown against `fpsTo` media scales by fpsFrom/fpsTo
 * (23.976 ↔ 25), then the fixed delay applies.
 */
export function resyncCueTime(
  cueSec: number,
  delayMs: number,
  fpsFrom: number | null,
  fpsTo: number | null,
): number {
  const scale = fpsFrom && fpsTo && fpsFrom > 0 && fpsTo > 0 ? fpsFrom / fpsTo : 1;
  return Math.max(0, cueSec * scale + clampDelayMs(delayMs) / 1000);
}

export const SUBTITLE_FPS_PRESETS = [23.976, 24, 25, 29.97, 30] as const;

export type EndBehaviour = 'next' | 'loop' | 'stop' | 'library';
export type EndAction = 'next' | 'restart' | 'stop' | 'library' | 'none';

/** End-of-media decision; queue loop modes win over the setting. */
export function decideEndAction(input: {
  behaviour: EndBehaviour;
  loop: 'off' | 'one' | 'all';
  hasNext: boolean;
}): EndAction {
  if (input.loop === 'one') return 'restart';
  if (input.behaviour === 'loop') return 'restart';
  if (input.behaviour === 'stop') return 'stop';
  if (input.behaviour === 'library') return input.hasNext ? 'next' : 'library';
  return input.hasNext ? 'next' : 'none';
}

/** Mid-stream retry backoff: 1s, 2s, 4s … capped, null = give up. */
export function retryDelayMs(attempt: number, maxAttempts = 5): number | null {
  if (attempt < 0 || attempt >= maxAttempts) return null;
  return Math.min(16_000, 1000 * 2 ** attempt);
}

export function stepVolume(volume: number, direction: 1 | -1, step = 0.05): number {
  if (!Number.isFinite(volume)) return direction > 0 ? step : 0;
  return Math.min(1, Math.max(0, Math.round((volume + direction * step) * 100) / 100));
}

export interface OsdState {
  text: string;
  shownAtMs: number;
  durationMs: number;
}
export function osdVisible(osd: OsdState | null, nowMs: number): boolean {
  return osd !== null && nowMs - osd.shownAtMs < osd.durationMs;
}
