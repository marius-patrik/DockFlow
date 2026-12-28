import type { LatencyVerdict } from './latency-verdict';

/**
 * Frame-gap verdict for client load under normal use (TODO row 11):
 * rAF gaps recorded while the latency sequence opens panels, switches
 * tabs and types in the palette. A healthy client paints every frame,
 * so gaps cluster at the display interval; lag shows up as gaps past
 * the panel-open budget. No frames recorded is a failure — an
 * unobserved client proves nothing. One gap past 4x budget (a frozen
 * beat) or more than a tenth of frames past budget (sustained lag)
 * fails; any gap past budget inside those bounds warns.
 */
export function frameGapVerdict(gapsMs: readonly number[], budgetMs: number): LatencyVerdict {
  const gaps = gapsMs.filter((gap) => Number.isFinite(gap) && gap > 0);
  if (gaps.length === 0) return 'fail';
  const overBudget = gaps.filter((gap) => gap > budgetMs).length;
  if (gaps.some((gap) => gap > budgetMs * 4)) return 'fail';
  if (overBudget / gaps.length > 0.1) return 'fail';
  if (overBudget > 0) return 'warn';
  return 'pass';
}
