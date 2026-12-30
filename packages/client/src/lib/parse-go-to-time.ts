import { clampSeek } from './clamp-seek';
import type { ChapterMark } from './video-playback';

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
