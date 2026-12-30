/**
 * Golden eval runner (.agents/plans/autonomy.md item 6): scripted scoring
 * of .agents/requirements/golden-tasks.md. The runner does not dispatch agents —
 * attempts are run per the protocol in golden-tasks.md (fresh context,
 * task brief, scorer != implementer) and recorded as a results JSON;
 * this script validates completeness, aggregates, detects regression
 * vs the previous run, and appends to .agents/requirements/golden-eval-runs.md.
 *
 * Usage:
 *   bun .dev/scripts/golden-eval.ts --template > results.json
 *   bun .dev/scripts/golden-eval.ts results.json [--previous prev.json] [--append]
 * Exit 1 on invalid results or regression (any must-not-do failure, or
 * total drop >10% vs previous run).
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { aggregateResults } from './aggregate-results';
import { detectRegression } from './detect-regression';
import { formatRunEntry } from './format-run-entry';
import { parseGoldenTasks } from './parse-golden-tasks';
import { parseLastRun } from './parse-last-run';
import { templateResults } from './template-results';
import { validateResults } from './validate-results';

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

export const DIMENSIONS = ['outcome', 'gates', 'scope', 'judgement'] as const;

export const ATTEMPTS_PER_TASK = 3;

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const args = process.argv.slice(2);
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const tasksPath =
    flag('--tasks') ?? path.join(root, '.agents/requirements/golden-tasks.md');
  const runsPath =
    flag('--runs') ?? path.join(root, '.agents/requirements/golden-eval-runs.md');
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
