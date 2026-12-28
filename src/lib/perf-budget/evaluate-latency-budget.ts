/**
 * Latency budget verdict (UX §10): a median at or under budget passes,
 * over budget warns, and past the regression multiple fails — the
 * headless gate's one rule, shared by every measured interaction.
 */
export type LatencyBudgetVerdict = 'pass' | 'warn' | 'fail';

export function evaluateLatencyBudget(
  medianMs: number,
  budgetMs: number,
  regressionMultiple = 4,
): LatencyBudgetVerdict {
  if (!Number.isFinite(medianMs) || medianMs > budgetMs * regressionMultiple) return 'fail';
  return medianMs > budgetMs ? 'warn' : 'pass';
}
