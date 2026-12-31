/** Scheduled scan is due only with enabled roots and a live interval. */
export function scanDue(options: {
  lastScanMs: number | null;
  intervalHours: number;
  nowMs: number;
  enabledRoots: number;
}): boolean {
  if (options.enabledRoots <= 0 || options.intervalHours <= 0) return false;
  if (options.lastScanMs == null) return true;
  return options.nowMs - options.lastScanMs >= options.intervalHours * 3_600_000;
}
