import type { SceneChapter } from './video-more';

/** Merge scene cuts closer than minGapSec into a chapter index. */
export function sceneChapters(cuts: number[], durationSec: number, minGapSec = 20): SceneChapter[] {
  const starts = [0];
  for (const cut of [...cuts].sort((a, b) => a - b)) {
    if (cut <= 0 || (durationSec > 0 && cut >= durationSec)) continue;
    if (cut - starts[starts.length - 1]! >= minGapSec) starts.push(cut);
  }
  return starts.map((startSec, i) => ({
    startSec,
    endSec: starts[i + 1] ?? (durationSec > 0 ? durationSec : startSec),
    title: `Scene ${i + 1}`,
  }));
}
