import type { MultiStepFlowSummaryRow } from '@dockflow/lib/multi-step-flow/multi-step-flow-types';

/**
 * The summarise-before-commit rows (UX §18): real values only, in
 * the order given, trimmed, one row per label (first wins) so the
 * summary never repeats or shows a blank consequence.
 */
export function flowSummaryRows(
  rows: Array<{ label: string; value: string | null | undefined }>,
): MultiStepFlowSummaryRow[] {
  const seen = new Set<string>();
  const summary: MultiStepFlowSummaryRow[] = [];
  for (const row of rows) {
    const label = row.label.trim();
    const value = row.value?.trim();
    if (!label || !value || seen.has(label)) continue;
    seen.add(label);
    summary.push({ label, value });
  }
  return summary;
}
