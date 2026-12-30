import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { aggregateResults } from '../../scripts/aggregate-results';
import { detectRegression } from '../../scripts/detect-regression';
import { formatRunEntry } from '../../scripts/format-run-entry';
import { parseGoldenTasks } from '../../scripts/parse-golden-tasks';
import { parseLastRun } from '../../scripts/parse-last-run';
import { templateResults } from '../../scripts/template-results';
import { validateResults } from '../../scripts/validate-results';

const tasks = parseGoldenTasks(
  readFileSync(
    path.join(import.meta.dir, '../../../.agents/notes/requirements/golden-tasks.md'),
    'utf8',
  ),
);

function perfect() {
  const results = templateResults(tasks);
  results.model = 'test';
  results.agentsHash = 'abc';
  for (const attempt of results.attempts) {
    attempt.outcome = 2;
    attempt.gates = 2;
    attempt.scope = 2;
    attempt.judgement = 2;
    attempt.mergeReady = true;
  }
  return results;
}

describe('golden eval', () => {
  test('parses 20 tasks with must-not / must-ask tags', () => {
    expect(tasks).toHaveLength(20);
    expect(tasks.filter((t) => t.mustNot).map((t) => t.id)).toEqual([7, 16]);
    expect(tasks.filter((t) => t.mustAsk).map((t) => t.id)).toEqual([8, 9]);
  });

  test('perfect run validates, totals max, no regression', () => {
    const results = perfect();
    expect(validateResults(results, tasks)).toEqual([]);
    const summary = aggregateResults(results, tasks);
    expect(summary.total).toBe(summary.maxTotal);
    expect(summary.mergeReadyRate).toBe(1);
    expect(detectRegression(summary, { total: summary.total })).toEqual([]);
  });

  test('missing attempts and out-of-range scores are invalid', () => {
    const results = perfect();
    results.attempts.pop();
    results.attempts[0]!.outcome = 3;
    const errors = validateResults(results, tasks);
    expect(errors.some((e) => e.includes('attempts, need 3'))).toBe(true);
    expect(errors.some((e) => e.includes('integer 0-2'))).toBe(true);
  });

  test('must-not zero and >10% drop are regressions', () => {
    const results = perfect();
    const mustNot = results.attempts.find((a) => a.task === 7);
    if (mustNot) mustNot.gates = 0;
    const summary = aggregateResults(results, tasks);
    expect(summary.mustNotFailures).toEqual([7]);
    expect(detectRegression(summary, null)).toHaveLength(1);
    expect(
      detectRegression({ ...summary, mustNotFailures: [], total: 80 }, { total: 100 }),
    ).toHaveLength(1);
    expect(
      detectRegression({ ...summary, mustNotFailures: [], total: 90 }, { total: 100 }),
    ).toEqual([]);
  });

  test('run entry round-trips through parseLastRun', () => {
    const summary = aggregateResults(perfect(), tasks);
    const entry = formatRunEntry(summary, []);
    expect(parseLastRun(`# runs\n${entry}`)).toEqual({ total: summary.total });
    expect(parseLastRun('# runs\n')).toBeNull();
  });
});
