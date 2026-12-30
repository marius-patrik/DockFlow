import {
  type SampleAssessment,
  type StartupKind,
  VIDEO_PERFORMANCE_BUDGETS,
} from './video-performance';

function percentile(sorted: number[], fraction: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1));
  return sorted[index] ?? 0;
}

/** Assess measured startup/seek samples against the §29 budget.
 * Within-budget requires p95 at or under budget — one fast sample
 * never proves the budget. Junk (negative/NaN) samples are dropped. */
export function assessSamples(kind: StartupKind, samplesMs: number[]): SampleAssessment {
  const clean = samplesMs
    .filter((value) => Number.isFinite(value) && value >= 0)
    .sort((a, b) => a - b);
  const budgetMs = VIDEO_PERFORMANCE_BUDGETS[kind];
  if (clean.length === 0) {
    return {
      kind,
      budgetMs,
      count: 0,
      p50Ms: null,
      p95Ms: null,
      maxMs: null,
      verdict: 'no-samples',
    };
  }
  const p95Ms = percentile(clean, 0.95);
  return {
    kind,
    budgetMs,
    count: clean.length,
    p50Ms: percentile(clean, 0.5),
    p95Ms,
    maxMs: clean[clean.length - 1] ?? null,
    verdict: p95Ms <= budgetMs ? 'within-budget' : 'over-budget',
  };
}
