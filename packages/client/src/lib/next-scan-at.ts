/** Next scheduled library scan, or null when scheduling is off (0 h). */
export function nextScanAt(lastScanMs: number | null, intervalHours: number): number | null {
  if (intervalHours <= 0) return null;
  return (lastScanMs ?? 0) + intervalHours * 3_600_000;
}
