import { timelineBookmarks } from './timeline-bookmarks';
import type { TimelineBookmark } from './video-playback-depth';

export function nearestBookmark(
  bookmarks: TimelineBookmark[],
  positionSec: number,
  direction: 1 | -1,
): TimelineBookmark | null {
  const sorted = timelineBookmarks(bookmarks, Number.MAX_SAFE_INTEGER);
  if (direction > 0) return sorted.find((b) => b.atSec > positionSec + 0.05) ?? null;
  return [...sorted].reverse().find((b) => b.atSec < positionSec - 0.05) ?? null;
}
