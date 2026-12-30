import type { TimeshiftSegment } from './video-recording';

/** Segments covering [behindLiveSec ago, live edge] for export, in
 * playback order. Whole segments only (stream-copy export). */
export function timeshiftExportSegments(
  segments: TimeshiftSegment[],
  behindLiveSec: number,
): TimeshiftSegment[] {
  if (segments.length === 0) return [];
  const total = segments.reduce((sum, s) => sum + s.durationSec, 0);
  const from = Math.max(0, total - Math.max(0, behindLiveSec));
  return segments.filter((s) => s.startSec + s.durationSec > from);
}
