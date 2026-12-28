/**
 * Cumulative layout shift from PerformanceObserver entries (UX §10):
 * shifts within 500 ms of user input are excluded, per the CLS spec,
 * so panel opens the user asked for never count against the budget.
 */
export interface LayoutShiftEntry {
  value: number;
  hadRecentInput?: boolean | undefined;
}

export function sumLayoutShift(entries: readonly LayoutShiftEntry[]): number {
  return entries.reduce(
    (total, entry) => total + (entry.hadRecentInput ? 0 : Math.max(0, entry.value)),
    0,
  );
}
