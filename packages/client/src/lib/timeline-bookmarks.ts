import { clamp, type TimelineBookmark } from './video-playback-depth';

export function timelineBookmarks(
  bookmarks: TimelineBookmark[],
  durationSec: number,
): (TimelineBookmark & { percent: number })[] {
  const duration = clamp(durationSec, 0, Number.MAX_SAFE_INTEGER, 0);
  const seen = new Set<number>();
  return bookmarks
    .filter(
      (b) => Number.isFinite(b.atSec) && b.atSec >= 0 && (duration === 0 || b.atSec <= duration),
    )
    .map((b) => ({
      atSec: Math.round(b.atSec * 10) / 10,
      label: String(b.label ?? '').slice(0, 120),
    }))
    .sort((a, b) => a.atSec - b.atSec)
    .filter((b) => (seen.has(b.atSec) ? false : (seen.add(b.atSec), true)))
    .slice(0, 500)
    .map((b) => ({
      ...b,
      percent: duration > 0 ? Math.round((b.atSec / duration) * 1000) / 10 : 0,
    }));
}
