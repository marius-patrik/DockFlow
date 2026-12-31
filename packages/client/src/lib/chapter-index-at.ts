import type { ChapterLike } from './video-playlist';

export function chapterIndexAt(chapters: ChapterLike[], positionSec: number): number {
  let index = -1;
  for (let i = 0; i < chapters.length; i++) {
    if (positionSec >= (chapters[i]?.startSec ?? Number.POSITIVE_INFINITY)) index = i;
    else break;
  }
  return index;
}
