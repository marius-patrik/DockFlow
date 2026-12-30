import type { Chapter } from './video-chapters';

/** Case-insensitive chapter search over titles and `chapter N` labels. */
export function searchChapters(chapters: Chapter[], query: string): Chapter[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return chapters;
  return chapters.filter(
    (chapter) =>
      chapter.title.toLowerCase().includes(needle) ||
      `chapter ${chapter.index + 1}`.includes(needle) ||
      chapter.startLabel === needle,
  );
}
