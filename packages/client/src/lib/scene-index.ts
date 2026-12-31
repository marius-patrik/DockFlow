import type { Chapter, SceneIndexEntry } from './video-chapters';
import { round3 } from './video-chapters-round3';

/**
 * Combined scene index: authored chapters plus scene cuts that fall at
 * least `minGapSec` from any existing entry, each with a thumbnail time
 * (entry midpoint, or every `thumbEverySec` inside long entries — the
 * first thumbnail time is the entry's, the schedule is returned too).
 */
export function sceneIndex(input: {
  chapters: Chapter[];
  sceneCuts: number[];
  durationSec: number;
  minGapSec?: number | undefined;
  thumbEverySec?: number | undefined;
}): { entries: SceneIndexEntry[]; thumbnailScheduleSec: number[] } {
  const minGap = input.minGapSec ?? 20;
  const duration = Math.max(0, input.durationSec || 0);
  const starts: Array<{ startSec: number; title: string; source: 'authored' | 'scene' }> =
    input.chapters.map((chapter) => ({
      startSec: chapter.startSec,
      title: chapter.title,
      source: 'authored' as const,
    }));
  if (starts.length === 0 || starts[0]!.startSec > 0)
    starts.unshift({ startSec: 0, title: 'Scene 1', source: 'scene' });
  let sceneCount = 0;
  for (const cut of [...input.sceneCuts].sort((a, b) => a - b)) {
    if (!Number.isFinite(cut) || cut <= 0 || (duration > 0 && cut >= duration)) continue;
    if (starts.some((entry) => Math.abs(entry.startSec - cut) < minGap)) continue;
    sceneCount += 1;
    starts.push({ startSec: cut, title: `Scene ${sceneCount + 1}`, source: 'scene' });
  }
  starts.sort((a, b) => a.startSec - b.startSec);
  const entries = starts.map((entry, index) => {
    const endSec = starts[index + 1]?.startSec ?? (duration || entry.startSec);
    return {
      startSec: round3(entry.startSec),
      endSec: round3(endSec),
      title: entry.title,
      source: entry.source,
      thumbnailAtSec: round3(
        entry.startSec + Math.min(5, Math.max(0, (endSec - entry.startSec) / 2)),
      ),
    };
  });
  const every = input.thumbEverySec ?? 30;
  const thumbnailScheduleSec: number[] = [];
  if (every > 0 && duration > 0)
    for (let at = every / 2; at < duration; at += every) thumbnailScheduleSec.push(round3(at));
  return { entries, thumbnailScheduleSec };
}
