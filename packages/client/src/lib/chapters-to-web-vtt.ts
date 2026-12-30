import type { Chapter } from './video-chapters';
import { vttTime } from './video-chapters-vtt-time';

/** WebVTT chapters track (`kind="chapters"`). */
export function chaptersToWebVtt(chapters: Chapter[]): string {
  const cues = chapters.map(
    (chapter) =>
      `${vttTime(chapter.startSec)} --> ${vttTime(Math.max(chapter.endSec, chapter.startSec + 0.001))}\n${chapter.title}`,
  );
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}
