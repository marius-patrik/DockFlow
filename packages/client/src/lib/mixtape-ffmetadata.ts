import type { MixtapePlan } from './music-creation';

/** ffmetadata document carrying the mixtape chapters. */
export function mixtapeFfmetadata(plan: MixtapePlan, title: string): string {
  const escapeValue = (value: string) => value.replace(/([=;#\\\n])/g, '\\$1');
  const lines = [';FFMETADATA1', `title=${escapeValue(title)}`, 'artist=Dockflow mixtape'];
  for (const chapter of plan.chapters) {
    lines.push(
      '[CHAPTER]',
      'TIMEBASE=1/1000',
      `START=${Math.round(chapter.startSec * 1000)}`,
      `END=${Math.round(chapter.endSec * 1000)}`,
      `title=${escapeValue(chapter.artist ? `${chapter.artist} - ${chapter.title}` : chapter.title)}`,
    );
  }
  return `${lines.join('\n')}\n`;
}
