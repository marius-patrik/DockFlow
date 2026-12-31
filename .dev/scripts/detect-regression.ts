import type { EvalSummary } from './golden-eval';

export function detectRegression(
  summary: EvalSummary,
  previous: Pick<EvalSummary, 'total'> | null,
): string[] {
  const reasons: string[] = [];
  if (summary.mustNotFailures.length)
    reasons.push(`must-not-do failure on task(s) ${summary.mustNotFailures.join(', ')}`);
  if (previous && previous.total > 0 && summary.total < previous.total * 0.9)
    reasons.push(`total ${summary.total} is >10% below previous ${previous.total}`);
  return reasons;
}
