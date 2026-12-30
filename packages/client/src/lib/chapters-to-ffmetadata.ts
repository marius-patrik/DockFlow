import type { Chapter } from './video-chapters';
import { escapeFfmetadata } from './video-chapters-escape-ffmetadata';

/** ffmetadata chapter block (ffmpeg `-i chapters.txt -map_metadata`). */
export function chaptersToFfmetadata(chapters: Chapter[]): string {
  const blocks = chapters.map(
    (chapter) =>
      `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${Math.round(chapter.startSec * 1000)}\nEND=${Math.round(chapter.endSec * 1000)}\ntitle=${escapeFfmetadata(chapter.title)}`,
  );
  return `;FFMETADATA1\n${blocks.join('\n')}\n`;
}
