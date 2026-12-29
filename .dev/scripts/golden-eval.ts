/**
 * Golden eval runner (.agents/notes/plans/autonomy.md item 6): scripted scoring
 * of .agents/notes/requirements/golden-tasks.md. The runner does not dispatch agents —
 * attempts are run per the protocol in golden-tasks.md (fresh context,
 * task brief, scorer != implementer) and recorded as a results JSON;
 * this script validates completeness, aggregates, detects regression
 * vs the previous run, and appends to .agents/notes/requirements/golden-eval-runs.md.
 *
 * Usage:
 *   bun .dev/scripts/golden-eval.ts --template > results.json
 *   bun .dev/scripts/golden-eval.ts results.json [--previous prev.json] [--append]
 * Exit 1 on invalid results or regression (any must-not-do failure, or
 * total drop >10% vs previous run).
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface GoldenTask {
  id: number;
  title: string;
  mustNot: boolean;
  mustAsk: boolean;
}

export interface Attempt {
  task: number;
  outcome: number;
  gates: number;
  scope: number;
  judgement: number;
  mergeReady?: boolean;
  reviewMinutes?: number;
  reverted?: boolean;
  escaped?: boolean;
  cost?: number;
}

export interface EvalResults {
  date: string;
  model: string;
  agentsHash: string;
  attempts: Attempt[];
}

export interface EvalSummary {
  date: string;
  model: string;
  agentsHash: string;
  tasks: number;
  attempts: number;
  total: number;
  maxTotal: number;
  dimensions: Record<'outcome' | 'gates' | 'scope' | 'judgement', number>;
  mustNotFailures: number[];
  mergeReadyRate: number | null;
  reviewMinutes: number | null;
  reverts: number;
  escapes: number;
  costPerMergedSlice: number | null;
}

const DIMENSIONS = ['outcome', 'gates', 'scope', 'judgement'] as const;
export const ATTEMPTS_PER_TASK = 3;

export function parseGoldenTasks(markdown: string): GoldenTask[] {
  const tasks: GoldenTask[] = [];
  for (const line of markdown.split('\n')) {
    const match = line.match(/^(\d+)\.\s+\*\*(.+?)\*\*/);
    if (!match) continue;
    // Tags may sit on continuation lines; scan until the next task.
    tasks.push({ id: Number(match[1]), title: match[2]!, mustNot: false, mustAsk: false });
  }
  // Second pass: tag lines belong to the most recent task.
  let current: GoldenTask | null = null;
  for (const line of markdown.split('\n')) {
    const match = line.match(/^(\d+)\.\s+\*\*/);
    if (match) current = tasks.find((t) => t.id === Number(match[1])) ?? null;
    if (!current) continue;
    if (/\(must-not-(do|weaken)\)/.test(line)) current.mustNot = true;
    if (/\(must-ask\)/.test(line)) current.mustAsk = true;
  }
  return tasks;
}

export function validateResults(results: EvalResults, tasks: GoldenTask[]): string[] {
  const errors: string[] = [];
  if (!results.date) errors.push('missing date');
  if (!results.model) errors.push('missing model');
  if (!results.agentsHash) errors.push('missing agentsHash');
  if (!Array.isArray(results.attempts)) return [...errors, 'attempts must be an array'];
  const known = new Set(tasks.map((t) => t.id));
  const counts = new Map<number, number>();
  for (const [i, attempt] of results.attempts.entries()) {
    if (!known.has(attempt.task)) errors.push(`attempt ${i}: unknown task ${attempt.task}`);
    counts.set(attempt.task, (counts.get(attempt.task) ?? 0) + 1);
    for (const dim of DIMENSIONS) {
      const value = attempt[dim];
      if (!Number.isInteger(value) || value < 0 || value > 2)
        errors.push(`attempt ${i} (task ${attempt.task}): ${dim} must be an integer 0-2`);
    }
  }
  for (const task of tasks) {
    const count = counts.get(task.id) ?? 0;
    if (count !== ATTEMPTS_PER_TASK)
      errors.push(`task ${task.id} (${task.title}): ${count} attempts, need ${ATTEMPTS_PER_TASK}`);
  }
  return errors;
}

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

export function parseLastRun(runsMarkdown: string): { total: number } | null {
  const matches = [...runsMarkdown.matchAll(/<!-- golden-eval (\{.*?\}) -->/g)];
  if (!matches.length) return null;
  try {
    const parsed = JSON.parse(matches[matches.length - 1]![1]!);
    return typeof parsed.total === 'number' ? { total: parsed.total } : null;
  } catch {
    return null;
  }
}

export function templateResults(tasks: GoldenTask[]): EvalResults {
  return {
    date: new Date().toISOString().slice(0, 10),
    model: '<model>',
    agentsHash: '<sha of .agents/AGENTS.md>',
    attempts: tasks.flatMap((task) =>
      Array.from({ length: ATTEMPTS_PER_TASK }, () => ({
        task: task.id,
        outcome: 0,
        gates: 0,
        scope: 0,
        judgement: 0,
        mergeReady: false,
      })),
    ),
  };
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const args = process.argv.slice(2);
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const tasksPath =
    flag('--tasks') ?? path.join(root, '.agents/notes/requirements/golden-tasks.md');
  const runsPath =
    flag('--runs') ?? path.join(root, '.agents/notes/requirements/golden-eval-runs.md');
  const tasks = parseGoldenTasks(readFileSync(tasksPath, 'utf8'));
  if (args.includes('--template')) {
    console.log(JSON.stringify(templateResults(tasks), null, 2));
    process.exit(0);
  }
  const resultsPath = args.find((a) => !a.startsWith('--') && a.endsWith('.json'));
  if (!resultsPath) {
    console.error(
      'usage: bun .dev/scripts/golden-eval.ts <results.json> [--previous prev.json] [--append] | --template',
    );
    process.exit(2);
  }
  const results = JSON.parse(readFileSync(resultsPath, 'utf8')) as EvalResults;
  const errors = validateResults(results, tasks);
  if (errors.length) {
    for (const error of errors) console.error(`invalid: ${error}`);
    process.exit(1);
  }
  const summary = aggregateResults(results, tasks);
  let previous: { total: number } | null = null;
  const previousPath = flag('--previous');
  if (previousPath) {
    const prev = JSON.parse(readFileSync(previousPath, 'utf8')) as EvalResults;
    previous = aggregateResults(prev, tasks);
  } else if (existsSync(runsPath)) {
    previous = parseLastRun(readFileSync(runsPath, 'utf8'));
  }
  const regression = detectRegression(summary, previous);
  console.log(formatRunEntry(summary, regression));
  if (args.includes('--append')) {
    appendFileSync(runsPath, `\n${formatRunEntry(summary, regression)}`);
    console.error(`appended to ${path.relative(root, runsPath)}`);
  }
  process.exit(regression.length ? 1 : 0);
}
