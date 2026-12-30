import type { TimeshiftBufferStats, TimeshiftSegment } from './video-recording';

export function timeshiftBufferStats(segments: TimeshiftSegment[]): TimeshiftBufferStats {
  const bufferedSec = segments.reduce((sum, s) => sum + s.durationSec, 0);
  return {
    segmentCount: segments.length,
    bufferedSec,
    sizeBytes: segments.reduce((sum, s) => sum + s.sizeBytes, 0),
    maxBehindLiveSec: Math.max(0, bufferedSec),
  };
}
