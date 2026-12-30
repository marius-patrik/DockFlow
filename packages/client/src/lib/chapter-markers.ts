import type { ChapterLike } from './video-playlist';

/** Timeline marker positions (percent) + hover labels for chapters. */
export function chapterMarkers(
  chapters: ChapterLike[],
  durationSec: number,
): Array<{ percent: number; label: string; startSec: number }> {
  if (durationSec <= 0) return [];
  return chapters
    .filter((chapter) => chapter.startSec > 0 && chapter.startSec < durationSec)
    .map((chapter, index) => ({
      percent: (chapter.startSec / durationSec) * 100,
      label: chapter.title?.trim() || `Chapter ${index + 2}`,
      startSec: chapter.startSec,
    }));
}
