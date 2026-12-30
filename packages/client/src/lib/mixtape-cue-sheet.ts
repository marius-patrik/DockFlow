import type { MixtapePlan } from './music-creation';

/** CUE sheet for the mixtape (companion to formats without chapters). */
export function mixtapeCueSheet(plan: MixtapePlan, title: string, filename: string): string {
  const quote = (value: string) => `"${value.replace(/"/g, "'")}"`;
  const stamp = (sec: number) => {
    const minutes = Math.floor(sec / 60);
    const seconds = Math.floor(sec % 60);
    const frames = Math.floor((sec % 1) * 75);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
  };
  const lines = [`TITLE ${quote(title)}`, `FILE ${quote(filename)} WAVE`];
  for (const chapter of plan.chapters) {
    lines.push(
      `  TRACK ${String(chapter.index + 1).padStart(2, '0')} AUDIO`,
      `    TITLE ${quote(chapter.title)}`,
      `    PERFORMER ${quote(chapter.artist || 'Unknown artist')}`,
      `    INDEX 01 ${stamp(chapter.startSec)}`,
    );
  }
  return `${lines.join('\n')}\n`;
}
