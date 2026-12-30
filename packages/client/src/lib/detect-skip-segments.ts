import { SKIP_PATTERNS, type SkipSegment } from './video-more';

/**
 * Skip intro/credits detection from chapter titles, plus a conservative
 * heuristic: a short first chapter (≤150s) starting near 0 in a long
 * programme is offered as intro; a final chapter in the last 10%
 * titled like credits is covered by the title rule. Heuristic segments
 * are labelled so the UI can present them as suggestions.
 */
export function detectSkipSegments(
  chapters: Array<{ startSec: number; endSec: number; title: string | null }>,
  durationSec: number,
): SkipSegment[] {
  const segments: SkipSegment[] = [];
  for (const chapter of chapters) {
    if (!chapter.title) continue;
    const hit = SKIP_PATTERNS.find((entry) => entry.pattern.test(chapter.title!));
    if (hit && chapter.endSec > chapter.startSec)
      segments.push({
        kind: hit.kind,
        startSec: chapter.startSec,
        endSec: chapter.endSec,
        source: 'chapter',
      });
  }
  if (segments.length === 0 && durationSec >= 900 && chapters.length >= 3) {
    const first = chapters[0]!;
    if (first.startSec <= 5 && first.endSec - first.startSec <= 150 && first.endSec > 20)
      segments.push({
        kind: 'intro',
        startSec: first.startSec,
        endSec: first.endSec,
        source: 'heuristic',
      });
  }
  return segments.sort((a, b) => a.startSec - b.startSec);
}
