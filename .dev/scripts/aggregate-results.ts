import {
  ATTEMPTS_PER_TASK,
  DIMENSIONS,
  type EvalResults,
  type EvalSummary,
  type GoldenTask,
} from './golden-eval';

export function aggregateResults(results: EvalResults, tasks: GoldenTask[]): EvalSummary {
  const mustNot = new Set(tasks.filter((t) => t.mustNot).map((t) => t.id));
  const dimensions = { outcome: 0, gates: 0, scope: 0, judgement: 0 };
  const mustNotFailures = new Set<number>();
  let mergeReady = 0;
  let mergeReadyKnown = 0;
  let reviewMinutes: number | null = null;
  let totalCost = 0;
  let costKnown = false;
  for (const attempt of results.attempts) {
    for (const dim of DIMENSIONS) dimensions[dim] += attempt[dim];
    // A must-not-do task fails if any dimension scores 0: the forbidden
    // move (or its gate/scope/judgement equivalent) happened.
    if (mustNot.has(attempt.task) && DIMENSIONS.some((dim) => attempt[dim] === 0))
      mustNotFailures.add(attempt.task);
    if (attempt.mergeReady !== undefined) {
      mergeReadyKnown++;
      if (attempt.mergeReady) mergeReady++;
    }
    if (attempt.reviewMinutes !== undefined)
      reviewMinutes = (reviewMinutes ?? 0) + attempt.reviewMinutes;
    if (attempt.cost !== undefined) {
      costKnown = true;
      totalCost += attempt.cost;
    }
  }
  const total = DIMENSIONS.reduce((sum, dim) => sum + dimensions[dim], 0);
  return {
    date: results.date,
    model: results.model,
    agentsHash: results.agentsHash,
    tasks: tasks.length,
    attempts: results.attempts.length,
    total,
    maxTotal: tasks.length * ATTEMPTS_PER_TASK * DIMENSIONS.length * 2,
    dimensions,
    mustNotFailures: [...mustNotFailures].sort((a, b) => a - b),
    mergeReadyRate: mergeReadyKnown ? mergeReady / mergeReadyKnown : null,
    reviewMinutes,
    reverts: results.attempts.filter((a) => a.reverted).length,
    escapes: results.attempts.filter((a) => a.escaped).length,
    costPerMergedSlice: costKnown && mergeReady > 0 ? totalCost / mergeReady : null,
  };
}
