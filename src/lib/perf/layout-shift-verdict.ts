import type { LatencyVerdict } from './latency-verdict';

/** One `layout-shift` PerformanceEntry, reduced to what CLS counts. */
export interface LayoutShiftEntry {
  value: number;
  hadRecentInput: boolean;
}

/**
 * Cumulative Layout Shift verdict for panel opens (UX checklist
 * §10, TODO row 45): shifts the user just caused by tapping/clicking
 * (`hadRecentInput`) are expected movement, everything else is
 * content jumping under them, so only the latter sums into CLS.
 * `null` means the observer never ran — an unobserved client fails
 * instead of reading perfectly stable. Over budget warns; past 4x
 * budget is the regression gate, matching the latency verdicts.
 */
export function layoutShiftVerdict(
  entries: readonly LayoutShiftEntry[] | null,
  budget: number,
): LatencyVerdict {
  if (entries === null) return 'fail';
  const cls = entries
    .filter((entry) => !entry.hadRecentInput && Number.isFinite(entry.value) && entry.value > 0)
    .reduce((sum, entry) => sum + entry.value, 0);
  if (cls > budget * 4) return 'fail';
  if (cls > budget) return 'warn';
  return 'pass';
}
