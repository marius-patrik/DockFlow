/**
 * Music slice 41: podcast & audiobook depth
 * (.agents/requirements/music-podcast-depth.md). Pure decision layer —
 * Podcasting 2.0 chapters, SRT/VTT/JSON transcripts with search,
 * retention + auto-download plans, episode queue, speech playback
 * parameters, audiobook progress. Transport/deletion run through
 * the existing offline/download paths.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface PodcastChapter {
  startSec: number;
  endSec: number | null;
  title: string;
  imageUrl: string;
  linkUrl: string;
  toc: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  const num = typeof value === 'string' ? Number(value) : value;
  return typeof num === 'number' && Number.isFinite(num) ? num : null;
}

function cleanUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch (error) {
    ignoreCaughtError(
      'clean podcast url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return '';
  }
}

/** Podcasting 2.0 chapters JSON (object or JSON text), junk-tolerant. */
export function parsePodcastChapters(input: unknown): PodcastChapter[] {
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch (error) {
      ignoreCaughtError(
        'parse podcast chapters',
        error,
        'unparseable JSON is the invalid-input outcome',
      );
      return [];
    }
  }
  const rawList = isRecord(data) && Array.isArray(data.chapters) ? data.chapters : [];
  const chapters: PodcastChapter[] = [];
  for (const raw of rawList.slice(0, 1000)) {
    if (!isRecord(raw)) continue;
    const startSec = finiteNumber(raw.startTime);
    if (startSec === null || startSec < 0) continue;
    const endSec = finiteNumber(raw.endTime);
    chapters.push({
      startSec,
      endSec: endSec !== null && endSec > startSec ? endSec : null,
      title: typeof raw.title === 'string' ? raw.title.trim().slice(0, 300) : '',
      imageUrl: cleanUrl(raw.img),
      linkUrl: cleanUrl(raw.url),
      toc: raw.toc !== false,
    });
  }
  chapters.sort((a, b) => a.startSec - b.startSec);
  for (let i = 0; i < chapters.length; i += 1) {
    const chapter = chapters[i];
    const next = chapters[i + 1];
    if (chapter && chapter.endSec === null && next) chapter.endSec = next.startSec;
  }
  return chapters;
}

export function chapterAt(
  chapters: PodcastChapter[],
  positionSec: number,
): { index: number; chapter: PodcastChapter; progress: number } | null {
  let found: { index: number; chapter: PodcastChapter; progress: number } | null = null;
  chapters.forEach((chapter, index) => {
    if (positionSec >= chapter.startSec) {
      const span = chapter.endSec !== null ? chapter.endSec - chapter.startSec : 0;
      found = {
        index,
        chapter,
        progress: span > 0 ? Math.min(1, (positionSec - chapter.startSec) / span) : 0,
      };
    }
  });
  return found;
}

export interface TranscriptCue {
  startSec: number;
  endSec: number | null;
  speaker: string;
  text: string;
}

function parseTimestamp(raw: string): number | null {
  const match = raw.trim().match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)(?:[.,](\d{1,3}))?$/);
  if (!match) return null;
  const [, hours, minutes, seconds, millis] = match;
  return (
    Number(hours ?? 0) * 3600 +
    Number(minutes) * 60 +
    Number(seconds) +
    Number((millis ?? '0').padEnd(3, '0')) / 1000
  );
}

function parseTimedText(text: string): TranscriptCue[] {
  const cues: TranscriptCue[] = [];
  const blocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim().length > 0);
    const timingIndex = lines.findIndex((line) => line.includes('-->'));
    if (timingIndex < 0) continue;
    const timing = lines[timingIndex] ?? '';
    const [startRaw, endRaw] = timing.split('-->').map((part) => part.trim().split(/\s+/)[0] ?? '');
    const startSec = parseTimestamp(startRaw ?? '');
    if (startSec === null) continue;
    let body = lines
      .slice(timingIndex + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    let speaker = '';
    const speakerMatch = body.match(/^([A-Z][\w .'-]{0,40}):\s+(.*)$/);
    if (speakerMatch) {
      speaker = (speakerMatch[1] ?? '').trim();
      body = speakerMatch[2] ?? body;
    }
    if (!body) continue;
    cues.push({
      startSec,
      endSec: parseTimestamp(endRaw ?? ''),
      speaker,
      text: body.slice(0, 2000),
    });
  }
  return cues;
}

function parseTranscriptJson(text: string): TranscriptCue[] | null {
  try {
    const data: unknown = JSON.parse(text);
    const segments = isRecord(data) && Array.isArray(data.segments) ? data.segments : null;
    if (!segments) return null;
    const cues: TranscriptCue[] = [];
    for (const raw of segments.slice(0, 10000)) {
      if (!isRecord(raw)) continue;
      const startSec = finiteNumber(raw.startTime);
      const body = typeof raw.body === 'string' ? raw.body.trim() : '';
      if (startSec === null || startSec < 0 || !body) continue;
      const endSec = finiteNumber(raw.endTime);
      cues.push({
        startSec,
        endSec: endSec !== null && endSec > startSec ? endSec : null,
        speaker: typeof raw.speaker === 'string' ? raw.speaker.trim().slice(0, 80) : '',
        text: body.slice(0, 2000),
      });
    }
    return cues;
  } catch (error) {
    ignoreCaughtError(
      'parse transcript json',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}

/** SRT / WebVTT / Podcasting 2.0 JSON transcript, auto-detected. */
export function parseTranscript(text: string): {
  format: 'srt' | 'vtt' | 'json' | 'unknown';
  cues: TranscriptCue[];
} {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    const cues = parseTranscriptJson(trimmed);
    if (cues) return { format: 'json', cues: cues.sort((a, b) => a.startSec - b.startSec) };
  }
  const cues = parseTimedText(trimmed).sort((a, b) => a.startSec - b.startSec);
  if (cues.length === 0) return { format: 'unknown', cues: [] };
  return { format: trimmed.startsWith('WEBVTT') ? 'vtt' : 'srt', cues };
}

export function foldForSearch(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export interface TranscriptHit {
  cueIndex: number;
  startSec: number;
  speaker: string;
  snippet: string;
}

/** Diacritics-folded transcript search; hits carry the seek target. */
export function searchTranscript(
  cues: TranscriptCue[],
  query: string,
  limit = 50,
): TranscriptHit[] {
  const needle = foldForSearch(query.trim());
  if (!needle) return [];
  const hits: TranscriptHit[] = [];
  cues.forEach((cue, cueIndex) => {
    if (hits.length >= Math.max(1, Math.min(500, limit))) return;
    const folded = foldForSearch(cue.text);
    const at = folded.indexOf(needle);
    if (at < 0) return;
    const from = Math.max(0, at - 40);
    const snippet = `${from > 0 ? '…' : ''}${cue.text.slice(from, at + needle.length + 40)}${at + needle.length + 40 < cue.text.length ? '…' : ''}`;
    hits.push({ cueIndex, startSec: cue.startSec, speaker: cue.speaker, snippet });
  });
  return hits;
}

export interface RetentionEpisode {
  id: string;
  title: string;
  publishedAt: string | null;
  played: boolean;
  downloaded: boolean;
  bookmarked: boolean;
}

export interface RetentionRules {
  keepLatest?: number | undefined;
  keepDays?: number | undefined;
  keepUnplayed?: boolean | undefined;
  keepBookmarked?: boolean | undefined;
}

export interface RetentionDecision {
  id: string;
  title: string;
  action: 'keep' | 'delete';
  reason: string;
}

/**
 * Retention over downloaded episodes. Delete is only ever
 * played + older than keepDays + beyond keepLatest; every other
 * episode is kept with the rule that saved it named.
 */
export function retentionPlan(
  episodes: RetentionEpisode[],
  rules: RetentionRules,
  now = new Date(),
): RetentionDecision[] {
  const keepLatest = Math.max(0, Math.floor(rules.keepLatest ?? 10));
  const keepDays = Math.max(0, rules.keepDays ?? 30);
  const downloaded = episodes
    .filter((episode) => episode.downloaded)
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  return downloaded.map((episode, index) => {
    const base = { id: episode.id, title: episode.title };
    if (index < keepLatest)
      return { ...base, action: 'keep' as const, reason: `within latest ${keepLatest}` };
    if (!episode.played && rules.keepUnplayed !== false)
      return { ...base, action: 'keep' as const, reason: 'unplayed' };
    if (episode.bookmarked && rules.keepBookmarked !== false)
      return { ...base, action: 'keep' as const, reason: 'bookmarked' };
    const published = episode.publishedAt ? Date.parse(episode.publishedAt) : Number.NaN;
    const ageDays = Number.isFinite(published) ? (now.getTime() - published) / 86_400_000 : 0;
    if (ageDays <= keepDays)
      return { ...base, action: 'keep' as const, reason: `within ${keepDays} days` };
    if (!episode.played) return { ...base, action: 'keep' as const, reason: 'unplayed' };
    return {
      ...base,
      action: 'delete' as const,
      reason: `played, ${Math.floor(ageDays)}d old, beyond latest ${keepLatest}`,
    };
  });
}

export interface AutoDownloadRules {
  enabled?: boolean | undefined;
  maxNew?: number | undefined;
  unplayedOnly?: boolean | undefined;
  order?: 'oldest-first' | 'newest-first' | undefined;
}

/** Which not-yet-downloaded episodes auto-download would fetch. */
export function autoDownloadPlan(
  episodes: RetentionEpisode[],
  rules: AutoDownloadRules,
): { id: string; title: string; reason: string }[] {
  if (rules.enabled === false) return [];
  const maxNew = Math.max(0, Math.floor(rules.maxNew ?? 3));
  const candidates = episodes
    .filter((episode) => !episode.downloaded)
    .filter((episode) => rules.unplayedOnly === false || !episode.played)
    .sort((a, b) => (a.publishedAt ?? '').localeCompare(b.publishedAt ?? ''));
  if (rules.order === 'newest-first') candidates.reverse();
  return candidates.slice(0, maxNew).map((episode) => ({
    id: episode.id,
    title: episode.title,
    reason: `auto-download (${rules.order ?? 'oldest-first'}, cap ${maxNew})`,
  }));
}

export interface QueueEpisode extends RetentionEpisode {
  durationSec: number | null;
  positionSec: number;
}

/** Episode queue: resume in-progress first, then unplayed in order. */
export function episodeQueuePlan(
  episodes: QueueEpisode[],
  options: { order?: 'oldest-first' | 'newest-first' | undefined; speed?: number | undefined } = {},
): { queue: { id: string; title: string; remainingSec: number }[]; totalRemainingSec: number } {
  const speed = Math.min(3, Math.max(0.5, options.speed ?? 1));
  const sorted = [...episodes].sort((a, b) =>
    (a.publishedAt ?? '').localeCompare(b.publishedAt ?? ''),
  );
  if (options.order === 'newest-first') sorted.reverse();
  const inProgress = sorted.filter((e) => !e.played && e.positionSec > 0);
  const unplayed = sorted.filter((e) => !e.played && e.positionSec <= 0);
  const queue = [...inProgress, ...unplayed].map((episode) => ({
    id: episode.id,
    title: episode.title,
    remainingSec: Math.max(0, (episode.durationSec ?? 0) - episode.positionSec),
  }));
  const totalRemainingSec = queue.reduce((sum, item) => sum + item.remainingSec, 0) / speed;
  return { queue, totalRemainingSec: Math.round(totalRemainingSec) };
}

export interface SpeechPlaybackPlan {
  speed: number;
  silenceTrim: { enabled: boolean; thresholdDb: number; maxSilenceSec: number };
  voiceBoost: {
    enabled: boolean;
    compressor: { thresholdDb: number; ratio: number; attackMs: number; releaseMs: number };
    presenceEq: { frequencyHz: number; gainDb: number };
    makeupGainDb: number;
  };
}

/** Speech parameters the player applies in its WebAudio graph. */
export function speechPlaybackPlan(options: {
  speed?: number | undefined;
  silenceTrim?: boolean | undefined;
  voiceBoost?: boolean | undefined;
}): SpeechPlaybackPlan {
  const speed = Math.min(3, Math.max(0.5, options.speed ?? 1));
  return {
    speed,
    silenceTrim: {
      enabled: options.silenceTrim === true,
      thresholdDb: -45,
      maxSilenceSec: 0.4,
    },
    voiceBoost: {
      enabled: options.voiceBoost === true,
      compressor: { thresholdDb: -24, ratio: 4, attackMs: 5, releaseMs: 180 },
      presenceEq: { frequencyHz: 3000, gainDb: 3 },
      makeupGainDb: 4,
    },
  };
}

export interface AudiobookChapterInput {
  title?: unknown | undefined;
  startSec?: unknown | undefined;
  endSec?: unknown | undefined;
  start_time?: unknown | undefined;
  end_time?: unknown | undefined;
  tags?: { title?: unknown } | undefined;
}

/** M4B-style audiobook: chapters, progress, remaining at speed. */
export function audiobookPlan(input: {
  title: string;
  durationSec: number;
  positionSec: number;
  speed?: number | undefined;
  chapters?: AudiobookChapterInput[] | undefined;
  bookmarks?: { atSec: number; note: string }[] | undefined;
}): {
  title: string;
  chapters: PodcastChapter[];
  currentChapter: { index: number; chapter: PodcastChapter; progress: number } | null;
  progressPercent: number;
  remainingSec: number;
  bookmarks: { atSec: number; note: string }[];
} {
  const durationSec = Math.max(0, input.durationSec);
  const positionSec = Math.min(durationSec, Math.max(0, input.positionSec));
  const speed = Math.min(3, Math.max(0.5, input.speed ?? 1));
  const chapters: PodcastChapter[] = (input.chapters ?? [])
    .map((raw): PodcastChapter | null => {
      const startSec = finiteNumber(raw.startSec ?? raw.start_time);
      if (startSec === null || startSec < 0) return null;
      const endSec = finiteNumber(raw.endSec ?? raw.end_time);
      const title =
        typeof raw.title === 'string'
          ? raw.title
          : typeof raw.tags?.title === 'string'
            ? raw.tags.title
            : '';
      return {
        startSec,
        endSec: endSec !== null && endSec > startSec ? endSec : null,
        title: title.trim().slice(0, 300),
        imageUrl: '',
        linkUrl: '',
        toc: true,
      };
    })
    .filter((chapter): chapter is PodcastChapter => chapter !== null)
    .sort((a, b) => a.startSec - b.startSec);
  for (let i = 0; i < chapters.length; i += 1) {
    const chapter = chapters[i];
    const next = chapters[i + 1];
    if (chapter && chapter.endSec === null) chapter.endSec = next ? next.startSec : durationSec;
  }
  const bookmarks = (input.bookmarks ?? [])
    .filter((b) => Number.isFinite(b.atSec) && b.atSec >= 0 && b.atSec <= durationSec)
    .map((b) => ({ atSec: b.atSec, note: String(b.note ?? '').slice(0, 500) }))
    .sort((a, b) => a.atSec - b.atSec);
  return {
    title: input.title.slice(0, 300),
    chapters,
    currentChapter: chapterAt(chapters, positionSec),
    progressPercent: durationSec > 0 ? Math.round((positionSec / durationSec) * 1000) / 10 : 0,
    remainingSec: Math.round((durationSec - positionSec) / speed),
    bookmarks,
  };
}
