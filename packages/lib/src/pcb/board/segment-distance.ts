import type { Track } from '@dockflow/lib/pcb/board/board-types';
import { pointSegmentDistance } from '@dockflow/lib/pcb/board/point-segment-distance';

export function segmentDistance(a: Track, b: Track): number {
  return Math.min(
    pointSegmentDistance(a.start[0], a.start[1], b.start, b.end),
    pointSegmentDistance(a.end[0], a.end[1], b.start, b.end),
    pointSegmentDistance(b.start[0], b.start[1], a.start, a.end),
    pointSegmentDistance(b.end[0], b.end[1], a.start, a.end),
  );
}
