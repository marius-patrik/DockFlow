import type { Edition, OrderedEntry, SegmentInfo } from './video-chapters';
import { round3 } from './video-chapters-round3';

/**
 * Virtual timeline for an ordered edition: enabled, non-hidden chapters
 * play back-to-back, each resolving its segment UID (null = this file).
 * Missing segments stay as flagged gaps of their authored length so the
 * timeline never silently shifts.
 */
export function orderedTimeline(
  edition: Edition,
  segments: SegmentInfo[],
  ownDurationSec = 0,
): { entries: OrderedEntry[]; virtualDurationSec: number; missingSegmentUids: string[] } {
  const byUid = new Map(segments.map((segment) => [segment.uid, segment]));
  const entries: OrderedEntry[] = [];
  const missing = new Set<string>();
  let cursor = 0;
  for (const chapter of edition.chapters) {
    if (chapter.hidden || chapter.enabled === false) continue;
    const segment = chapter.segmentUid ? byUid.get(chapter.segmentUid) : undefined;
    const segmentDuration = chapter.segmentUid ? (segment?.durationSec ?? 0) : ownDurationSec;
    const missingSegment = Boolean(chapter.segmentUid) && !segment;
    if (missingSegment && chapter.segmentUid) missing.add(chapter.segmentUid);
    const sourceStart = Math.max(0, chapter.startSec || 0);
    let sourceEnd =
      chapter.endSec != null && chapter.endSec > sourceStart
        ? chapter.endSec
        : segmentDuration > sourceStart
          ? segmentDuration
          : sourceStart;
    if (segmentDuration > 0) sourceEnd = Math.min(sourceEnd, segmentDuration);
    const length = Math.max(0, sourceEnd - sourceStart);
    entries.push({
      index: entries.length,
      title: chapter.title?.trim() || `Chapter ${entries.length + 1}`,
      segmentUid: chapter.segmentUid ?? null,
      virtualStartSec: round3(cursor),
      virtualEndSec: round3(cursor + length),
      sourceStartSec: round3(sourceStart),
      sourceEndSec: round3(sourceEnd),
      missingSegment,
    });
    cursor += length;
  }
  return {
    entries,
    virtualDurationSec: round3(cursor),
    missingSegmentUids: [...missing],
  };
}
