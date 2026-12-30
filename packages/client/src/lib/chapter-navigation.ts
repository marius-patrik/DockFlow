import type { Chapter, ChapterNavigation } from './video-chapters';
import { round3 } from './video-chapters-round3';

/**
 * Navigation readout at a position: current chapter, previous target
 * (restart current when >3 s in, else prior chapter — transport
 * behaviour), next target, in-chapter progress, and the named menu.
 */
export function chapterNavigation(
  chapters: Chapter[],
  positionSec: number,
  restartThresholdSec = 3,
): ChapterNavigation {
  const position = Math.max(0, Number.isFinite(positionSec) ? positionSec : 0);
  let current: Chapter | null = null;
  for (const chapter of chapters) if (chapter.startSec <= position) current = chapter;
  const index = current?.index ?? -1;
  const next = chapters[index + 1] ?? null;
  const previousTargetSec = !current
    ? null
    : position - current.startSec > restartThresholdSec
      ? current.startSec
      : (chapters[index - 1]?.startSec ?? current.startSec);
  const span = current ? current.endSec - current.startSec : 0;
  return {
    current,
    previousTargetSec,
    nextTargetSec: next?.startSec ?? null,
    progressInChapter:
      current && span > 0
        ? round3(Math.min(1, Math.max(0, (position - current.startSec) / span)))
        : 0,
    remainingInChapterSec: current ? round3(Math.max(0, current.endSec - position)) : 0,
    menu: chapters.map((chapter) => ({ ...chapter, active: chapter.index === index })),
  };
}
