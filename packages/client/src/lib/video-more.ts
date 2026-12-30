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

function parseTimestamp(raw: string): number | null {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/.exec(raw.trim());
  if (!match) return null;
  const [, h, m, s, ms] = match;
  return Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms!.padEnd(3, '0')) / 1000;
}

function stripCueMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

/** Parse WebVTT or SRT cue text (ffmpeg converts any text track to VTT). */
export function parseCues(content: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = content.replace(/\r\n?/g, '\n').split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim() !== '');
    const timingAt = lines.findIndex((line) => line.includes('-->'));
    if (timingAt < 0) continue;
    const [startRaw, rest] = lines[timingAt]!.split('-->');
    const startSec = parseTimestamp(startRaw ?? '');
    const endSec = parseTimestamp((rest ?? '').trim().split(/\s+/)[0] ?? '');
    if (startSec === null || endSec === null || endSec < startSec) continue;
    const text = stripCueMarkup(lines.slice(timingAt + 1).join(' '));
    if (text) cues.push({ startSec, endSec, text });
  }
  return cues.sort((a, b) => a.startSec - b.startSec);
}

export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export interface TranscriptHit extends Cue {
  index: number;
}

/** Diacritics-insensitive multi-word transcript search. */
export function searchTranscript(cues: Cue[], query: string, limit = 100): TranscriptHit[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const hits: TranscriptHit[] = [];
  cues.forEach((cue, index) => {
    const folded = foldText(cue.text);
    if (words.every((word) => folded.includes(word))) hits.push({ ...cue, index });
  });
  return hits.slice(0, Math.max(1, limit));
}

export function formatTimestamp(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

/** Copyable transcript, optionally with [m:ss] prefixes. */
export function formatTranscript(cues: Cue[], withTimestamps: boolean): string {
  return cues
    .map((cue) => (withTimestamps ? `[${formatTimestamp(cue.startSec)}] ${cue.text}` : cue.text))
    .join('\n');
}

export function activeCue(cues: Cue[], positionSec: number): Cue | null {
  return cues.find((cue) => positionSec >= cue.startSec && positionSec < cue.endSec) ?? null;
}

/** Dual subtitles: the cue pair showing at a position, primary + secondary. */
export function dualCuesAt(
  primary: Cue[],
  secondary: Cue[],
  positionSec: number,
): { primary: Cue | null; secondary: Cue | null } {
  return { primary: activeCue(primary, positionSec), secondary: activeCue(secondary, positionSec) };
}

// ---------------------------------------------------- scene chapters --

/** Parse ffmpeg `select='gt(scene,N)',showinfo` stderr pts_time values. */
export function parseSceneTimestamps(stderr: string): number[] {
  const times: number[] = [];
  for (const match of stderr.matchAll(/pts_time:([0-9]+(?:\.[0-9]+)?)/g)) {
    const value = Number(match[1]);
    if (Number.isFinite(value)) times.push(value);
  }
  return times;
}

export interface SceneChapter {
  startSec: number;
  endSec: number;
  title: string;
}

/** Merge scene cuts closer than minGapSec into a chapter index. */
export function sceneChapters(cuts: number[], durationSec: number, minGapSec = 20): SceneChapter[] {
  const starts = [0];
  for (const cut of [...cuts].sort((a, b) => a - b)) {
    if (cut <= 0 || (durationSec > 0 && cut >= durationSec)) continue;
    if (cut - starts[starts.length - 1]! >= minGapSec) starts.push(cut);
  }
  return starts.map((startSec, i) => ({
    startSec,
    endSec: starts[i + 1] ?? (durationSec > 0 ? durationSec : startSec),
    title: `Scene ${i + 1}`,
  }));
}

// ------------------------------------------------------ skip segments --

export interface SkipSegment {
  kind: 'intro' | 'credits' | 'recap';
  startSec: number;
  endSec: number;
  source: 'chapter' | 'heuristic';
}

const SKIP_PATTERNS: Array<{ kind: SkipSegment['kind']; pattern: RegExp }> = [
  { kind: 'intro', pattern: /\b(intro|opening|title sequence|theme)\b/i },
  { kind: 'recap', pattern: /\b(recap|previously on)\b/i },
  { kind: 'credits', pattern: /\b(credits|ending|outro|end titles)\b/i },
];

/**
 * Skip intro/credits detection from chapter titles, plus a conservative
 * heuristic: a short first chapter (≤150s) starting near 0 in a long
 * programme is offered as intro; a final chapter in the last 10%
 * titled like credits is covered by the title rule. Heuristic segments
 * are labelled so the UI can present them as suggestions.
 */
export function detectSkipSegments(
  chapters: Array<{ startSec: number; endSec: number; title: string | null }>,
  durationSec: number,
): SkipSegment[] {
  const segments: SkipSegment[] = [];
  for (const chapter of chapters) {
    if (!chapter.title) continue;
    const hit = SKIP_PATTERNS.find((entry) => entry.pattern.test(chapter.title!));
    if (hit && chapter.endSec > chapter.startSec)
      segments.push({
        kind: hit.kind,
        startSec: chapter.startSec,
        endSec: chapter.endSec,
        source: 'chapter',
      });
  }
  if (segments.length === 0 && durationSec >= 900 && chapters.length >= 3) {
    const first = chapters[0]!;
    if (first.startSec <= 5 && first.endSec - first.startSec <= 150 && first.endSec > 20)
      segments.push({
        kind: 'intro',
        startSec: first.startSec,
        endSec: first.endSec,
        source: 'heuristic',
      });
  }
  return segments.sort((a, b) => a.startSec - b.startSec);
}

// ------------------------------------------------- loudness/dialogue --

export interface Loudness {
  integratedLufs: number;
  truePeakDbtp: number;
  loudnessRangeLu: number;
  thresholdLufs: number;
}

/** Parse the JSON block ffmpeg loudnorm prints to stderr. */
export function parseLoudnorm(stderr: string): Loudness | null {
  const start = stderr.lastIndexOf('{');
  const end = stderr.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const raw = JSON.parse(stderr.slice(start, end + 1)) as Record<string, string>;
    const num = (key: string) => Number(raw[key]);
    const integratedLufs = num('input_i');
    if (!Number.isFinite(integratedLufs)) return null;
    return {
      integratedLufs,
      truePeakDbtp: num('input_tp'),
      loudnessRangeLu: num('input_lra'),
      thresholdLufs: num('input_thresh'),
    };
  } catch (error) {
    ignoreCaughtError(
      'parse loudnorm output',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}

export type LoudnessTarget = 'broadcast' | 'streaming' | 'podcast';

export const LOUDNESS_TARGETS: Record<LoudnessTarget, number> = {
  broadcast: -23, // EBU R128
  streaming: -14,
  podcast: -16,
};

export function loudnessGainDb(loudness: Loudness, target: LoudnessTarget): number {
  const wanted = LOUDNESS_TARGETS[target] - loudness.integratedLufs;
  // Never push true peak over -1 dBTP.
  const headroom = -1 - loudness.truePeakDbtp;
  return Math.round(Math.min(wanted, headroom) * 10) / 10;
}

/**
 * Dialogue enhancement audio filter: centre-channel emphasis for
 * surround (pan), speech-band EQ + gentle compression for any layout.
 * Returned as an ffmpeg -af chain; the panel applies it by reopening
 * with the server filter, agents via convert profiles.
 */
export function dialogueEnhanceFilter(channels: number | null): string {
  const speechEq =
    'highpass=f=90,equalizer=f=300:width_type=o:width=1:g=-3,equalizer=f=2500:width_type=o:width=1.5:g=4,equalizer=f=6000:width_type=o:width=1:g=2,acompressor=threshold=-18dB:ratio=3:attack=10:release=200';
  if (channels !== null && channels >= 6)
    return `pan=stereo|c0=0.6*c0+1.4*c2+0.4*c4|c1=0.6*c1+1.4*c2+0.4*c5,${speechEq}`;
  return speechEq;
}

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

export function validateClip(request: ClipRequest): string | null {
  if (!Number.isFinite(request.startSec) || request.startSec < 0) return 'start must be ≥ 0';
  if (!Number.isFinite(request.endSec) || request.endSec <= request.startSec)
    return 'end must be after start';
  if (request.endSec - request.startSec > 120) return 'clips are capped at 120 seconds';
  if (request.width < 160 || request.width > 1920) return 'width must be 160–1920';
  if (request.fps < 1 || request.fps > 30) return 'fps must be 1–30';
  if (request.caption && request.caption.length > 120) return 'caption is capped at 120 chars';
  return null;
}

function escapeDrawtext(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/%/g, '\\%');
}

/** Typed ffmpeg argv for a clip export (no shell, caption escaped). */
export function buildClipArgs(input: string, output: string, request: ClipRequest): string[] {
  const duration = request.endSec - request.startSec;
  const filters = [`fps=${request.fps}`, `scale=${request.width}:-2:flags=lanczos`];
  if (request.caption)
    filters.push(
      `drawtext=text='${escapeDrawtext(request.caption)}':fontsize=${Math.max(14, Math.round(request.width / 18))}:fontcolor=white:borderw=2:bordercolor=black:x=(w-text_w)/2:y=h-text_h-12`,
    );
  const args = [
    '-hide_banner',
    '-y',
    '-ss',
    String(request.startSec),
    '-i',
    input,
    '-t',
    String(duration),
  ];
  if (request.format === 'gif') {
    args.push(
      '-filter_complex',
      `[0:v]${filters.join(',')},split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer`,
      '-loop',
      '0',
    );
  } else if (request.format === 'webp') {
    args.push(
      '-vf',
      filters.join(','),
      '-c:v',
      'libwebp',
      '-lossless',
      '0',
      '-q:v',
      '70',
      '-loop',
      '0',
      '-an',
    );
  } else {
    args.push(
      '-vf',
      filters.join(','),
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
    );
  }
  args.push(output);
  return args;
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

/** Oldest cache first until total usage fits the budget. Outputs untouched. */
export function planPrune(entries: StorageEntry[], budgetBytes: number): PrunePlan {
  const total = entries.reduce((sum, entry) => sum + entry.sizeBytes, 0);
  const cacheOldest = entries
    .filter((entry) => entry.kind === 'cache')
    .sort((a, b) => a.modifiedMs - b.modifiedMs);
  const toDelete: StorageEntry[] = [];
  let remaining = total;
  for (const entry of cacheOldest) {
    if (remaining <= budgetBytes) break;
    toDelete.push(entry);
    remaining -= entry.sizeBytes;
  }
  return {
    delete: toDelete,
    freedBytes: total - remaining,
    remainingBytes: remaining,
  };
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

export function findDuplicates(items: LibraryItemLite[]): DuplicateGroup[] {
  const groups = new Map<string, LibraryItemLite[]>();
  for (const item of items) {
    const key = foldText(item.title)
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    if (!key) continue;
    const bucket = groups.get(key) ?? [];
    // Same title but wildly different duration = different work.
    const compatible = bucket.every(
      (other) =>
        item.durationSec === null ||
        other.durationSec === null ||
        Math.abs(item.durationSec - other.durationSec) <= Math.max(30, item.durationSec * 0.05),
    );
    if (compatible) bucket.push(item);
    groups.set(key, bucket);
  }
  return [...groups.entries()]
    .filter(([, bucket]) => bucket.length > 1)
    .map(([title, bucket]) => {
      const ranked = [...bucket].sort(
        (a, b) => (b.height ?? 0) - (a.height ?? 0) || b.sizeBytes - a.sizeBytes,
      );
      return { title, items: ranked, bestPath: ranked[0]!.path };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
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

export function playbackAnalytics(items: WatchItemLite[]): PlaybackAnalytics {
  const started = items.filter((item) => item.playCount > 0 || item.positionSec > 0);
  const completed = items.filter((item) => item.watched);
  const estimatedWatchedSec = items.reduce((sum, item) => {
    const perPlay = item.watched
      ? (item.durationSec ?? item.positionSec)
      : Math.min(item.positionSec, item.durationSec ?? item.positionSec);
    return sum + perPlay * Math.max(1, item.playCount);
  }, 0);
  return {
    items: items.length,
    started: started.length,
    completed: completed.length,
    completionRate: started.length ? completed.length / started.length : 0,
    estimatedWatchedSec: Math.round(estimatedWatchedSec),
    totalPlays: items.reduce((sum, item) => sum + item.playCount, 0),
    mostReplayed: [...items]
      .filter((item) => item.playCount > 1)
      .sort((a, b) => b.playCount - a.playCount)
      .slice(0, 10)
      .map((item) => ({ title: item.title, playCount: item.playCount })),
  };
}

// ---------------------------------------------------------- ambient --

/** Average colour of RGB samples for ambient bleed; null when empty. */
export function ambientColour(
  samples: Array<{ r: number; g: number; b: number }>,
): { r: number; g: number; b: number } | null {
  if (samples.length === 0) return null;
  const sum = samples.reduce(
    (acc, sample) => ({ r: acc.r + sample.r, g: acc.g + sample.g, b: acc.b + sample.b }),
    { r: 0, g: 0, b: 0 },
  );
  return {
    r: Math.round(sum.r / samples.length),
    g: Math.round(sum.g / samples.length),
    b: Math.round(sum.b / samples.length),
  };
}
