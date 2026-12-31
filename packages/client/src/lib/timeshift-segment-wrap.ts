import type { TimeshiftConfig } from './video-recording';

/** Segment files the ring keeps (window + one in-flight segment). */
export function timeshiftSegmentWrap(config: TimeshiftConfig): number {
  return Math.ceil(config.windowSec / config.segmentSec) + 1;
}
