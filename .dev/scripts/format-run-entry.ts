import { ATTEMPTS_PER_TASK, type EvalSummary } from './golden-eval';

export function formatRunEntry(summary: EvalSummary, regression: string[]): string {
  const pct = (v: number | null) => (v === null ? 'n/a' : `${Math.round(v * 100)}%`);
  const num = (v: number | null) => (v === null ? 'n/a' : String(Math.round(v * 100) / 100));
  return [
    `## ${summary.date} — ${summary.model}`,
    '',
    `- AGENTS.md hash: \`${summary.agentsHash}\``,
    `- Total: **${summary.total}/${summary.maxTotal}** (${summary.tasks} tasks × ${ATTEMPTS_PER_TASK} attempts)`,
    `- Dimensions: outcome ${summary.dimensions.outcome}, gates ${summary.dimensions.gates}, scope ${summary.dimensions.scope}, judgement ${summary.dimensions.judgement}`,
    `- Must-not-do failures: ${summary.mustNotFailures.length ? summary.mustNotFailures.join(', ') : 'none'}`,
    `- Merge-ready rate: ${pct(summary.mergeReadyRate)} · review minutes: ${num(summary.reviewMinutes)} · reverts: ${summary.reverts} · escapes: ${summary.escapes} · cost/merged slice: ${num(summary.costPerMergedSlice)}`,
    `- Regression: ${regression.length ? regression.join('; ') : 'none'}`,
    `<!-- golden-eval ${JSON.stringify({ total: summary.total, mustNotFailures: summary.mustNotFailures })} -->`,
    '',
  ].join('\n');
}
