import type { PodcastChapter } from './music-podcast-depth';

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
