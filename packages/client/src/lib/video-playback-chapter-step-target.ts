import type { ChapterMark } from './video-playback';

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
