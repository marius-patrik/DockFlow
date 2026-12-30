import { chapterIndexAt } from './chapter-index-at';
import type { ChapterLike } from './video-playlist';

/** Chapter next/previous target time. Previous restarts the current
 * chapter when more than 3s in (VLC behaviour), else goes back one. */
export function chapterStepTarget(
  chapters: ChapterLike[],
  positionSec: number,
  direction: 1 | -1,
): number | null {
  if (chapters.length === 0) return null;
  const current = chapterIndexAt(chapters, positionSec);
  if (direction === 1) {
    const next = chapters[current + 1];
    return next ? next.startSec : null;
  }
  const chapter = chapters[current];
  if (chapter && positionSec - chapter.startSec > 3) return chapter.startSec;
  const prev = chapters[current - 1];
  return prev ? prev.startSec : 0;
}
