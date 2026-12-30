import type { AudioChapter } from './music-formats';

/** Normalise ffprobe chapters (seconds as strings) for display. */
export function normaliseChapters(raw: unknown): AudioChapter[] {
  if (!Array.isArray(raw)) return [];
  const chapters: AudioChapter[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const start = Number(record.start_time);
    if (!Number.isFinite(start) || start < 0) continue;
    const end = Number(record.end_time);
    const tags =
      record.tags && typeof record.tags === 'object'
        ? (record.tags as Record<string, unknown>)
        : {};
    chapters.push({
      title: typeof tags.title === 'string' && tags.title ? tags.title : '',
      startMs: Math.round(start * 1000),
      endMs: Number.isFinite(end) && end > start ? Math.round(end * 1000) : null,
    });
  }
  chapters.sort((a, b) => a.startMs - b.startMs);
  chapters.forEach((chapter, index) => {
    if (!chapter.title) chapter.title = `Chapter ${index + 1}`;
  });
  return chapters;
}
