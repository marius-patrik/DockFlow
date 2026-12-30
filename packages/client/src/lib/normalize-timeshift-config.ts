import type { TimeshiftConfig } from './video-recording';

export function normalizeTimeshiftConfig(input: {
  windowSec?: number | null;
  segmentSec?: number | null;
}): TimeshiftConfig {
  const clamp = (value: number | null | undefined, min: number, max: number, fallback: number) =>
    value == null || !Number.isFinite(value)
      ? fallback
      : Math.min(max, Math.max(min, Math.round(value)));
  return {
    windowSec: clamp(input.windowSec, 60, 4 * 3600, 1800),
    segmentSec: clamp(input.segmentSec, 2, 10, 4),
  };
}
