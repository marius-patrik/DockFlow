import { chapterAt } from './chapter-at';
import type { AudiobookChapterInput, PodcastChapter } from './music-podcast-depth';
import { finiteNumber } from './music-podcast-depth-finite-number';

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
