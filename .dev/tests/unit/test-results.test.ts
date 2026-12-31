import { describe, expect, test } from 'bun:test';
import { parseTestDeclarations } from '@dockflow/plugin-code/functions/vscode-testing';
import {
  applyResultsToTree,
  compareTestRuns,
  countObserved,
  detectTestRunner,
  mergeTestRuns,
  parseTestRunOutput,
  reconcileTestRun,
  rerunFailedLabels,
  stripAnsi,
} from '@/lib/test-results';

const BUN = [
  'bun test v1.3.0',
  '(pass) alpha > adds [0.12ms]',
  '(fail) alpha > breaks [1.50ms]',
  '  error: expected 1 to be 2',
  '      at a.test.ts:4:1',
  '(skip) later',
  '',
  ' 1 pass',
  ' 1 fail',
  ' 1 skip',
  'Ran 3 tests across 1 file. [12.00ms]',
].join('\n');

const VITEST = [
  ' ✓ src/a.test.ts (3 tests) 12ms',
  '   ✓ alpha > adds 2ms',
  '   × alpha > breaks 3ms',
  '     → expected 1 to be 2',
  '   ↓ later',
  ' Test Files  1 failed (1)',
  '      Tests  1 failed | 1 passed | 1 skipped (3)',
].join('\n');

const JEST = [
  'FAIL src/a.test.ts',
  '  alpha',
  '    ✓ adds (2 ms)',
  '    ✕ breaks (3 ms)',
  '    ○ skipped later',
  'Tests:       1 failed, 1 skipped, 1 passed, 3 total',
].join('\n');

const TAP = [
  'TAP version 13',
  'ok 1 - adds',
  'not ok 2 - breaks',
  '  ---',
  '  duration_ms: 1.5',
  "  error: 'boom'",
  '  ...',
  'ok 3 - later # SKIP',
  '1..3',
  '# pass 1',
  '# fail 1',
  '# skipped 1',
].join('\n');

describe('detectTestRunner / stripAnsi', () => {
  test('detects each runner shape, unknown otherwise', () => {
    expect(detectTestRunner(BUN)).toBe('bun');
    expect(detectTestRunner(VITEST)).toBe('vitest');
    expect(detectTestRunner(JEST)).toBe('jest');
    expect(detectTestRunner(TAP)).toBe('node');
    expect(detectTestRunner('hello world')).toBe('unknown');
  });
  test('strips ANSI colour codes before parsing', () => {
    const coloured = `\u001b[32m(pass) adds [1.00ms]\u001b[0m`;
    expect(stripAnsi(coloured)).toBe('(pass) adds [1.00ms]');
    expect(parseTestRunOutput(coloured).results[0]?.status).toBe('passed');
  });
});

describe('parseTestRunOutput', () => {
  test('bun: statuses, suite path, durations, failure message, summary', () => {
    const run = parseTestRunOutput(BUN);
    expect(run.runner).toBe('bun');
    expect(run.issues).toEqual([]);
    expect(run.results.map((r) => [r.label, r.status])).toEqual([
      ['adds', 'passed'],
      ['breaks', 'failed'],
      ['later', 'skipped'],
    ]);
    expect(run.results[0]?.suitePath).toEqual(['alpha']);
    expect(run.results[1]?.durationMs).toBe(1.5);
    expect(run.results[1]?.message).toContain('expected 1 to be 2');
    expect(run.summary).toEqual({ passed: 1, failed: 1, skipped: 1, total: 3 });
  });
  test('vitest: file line is not a test, path carried, summary parsed', () => {
    const run = parseTestRunOutput(VITEST);
    expect(run.results).toHaveLength(3);
    expect(run.results[0]?.path).toBe('src/a.test.ts');
    expect(run.results[1]?.message).toContain('expected 1 to be 2');
    expect(run.summary).toEqual({ passed: 1, failed: 1, skipped: 1, total: 3 });
  });
  test('jest: PASS/FAIL path, ○ skipped prefix stripped', () => {
    const run = parseTestRunOutput(JEST);
    expect(run.results.map((r) => r.label)).toEqual(['adds', 'breaks', 'later']);
    expect(run.results[2]?.status).toBe('skipped');
    expect(run.results[0]?.durationMs).toBe(2);
    expect(run.summary?.total).toBe(3);
  });
  test('node TAP: directives, yaml duration/error, plan total', () => {
    const run = parseTestRunOutput(TAP);
    expect(run.results.map((r) => r.status)).toEqual(['passed', 'failed', 'skipped']);
    expect(run.results[1]?.durationMs).toBe(1.5);
    expect(run.results[1]?.message).toBe('boom');
    expect(run.summary).toEqual({ passed: 1, failed: 1, skipped: 1, total: 3 });
  });
  test('empty and unrecognised output are named, never invented', () => {
    expect(parseTestRunOutput('  \n').issues[0]?.code).toBe('empty-output');
    const junk = parseTestRunOutput('some log line\nanother');
    expect(junk.runner).toBe('unknown');
    expect(junk.results).toEqual([]);
    expect(junk.issues[0]?.code).toBe('unrecognised-output');
  });
  test('duplicate result keeps last and is named; explicit runner wins', () => {
    const run = parseTestRunOutput('(fail) adds [1ms]\n(pass) adds [2ms]', 'bun');
    expect(run.results).toHaveLength(1);
    expect(run.results[0]?.status).toBe('passed');
    expect(run.issues[0]?.code).toBe('duplicate-result');
  });
  test('recognised runner with no per-test lines names no-results', () => {
    const run = parseTestRunOutput('Test Files  1 passed (1)');
    expect(run.issues.map((i) => i.code)).toContain('no-results');
  });
});

describe('reconcileTestRun', () => {
  test('agreeing summary + exit code: no issues', () => {
    expect(reconcileTestRun(parseTestRunOutput(BUN), 1)).toEqual([]);
  });
  test('summary disagreement and exit-code disagreement are named', () => {
    const run = parseTestRunOutput('(pass) adds [1ms]\n 2 pass\nRan 2 tests across 1 file.');
    const codes = reconcileTestRun(run, 1).map((i) => i.code);
    expect(codes).toContain('summary-mismatch');
    expect(codes).toContain('exit-code-mismatch');
    expect(reconcileTestRun(parseTestRunOutput(BUN), 0)[0]?.code).toBe('exit-code-mismatch');
  });
  test('countObserved tallies', () => {
    expect(countObserved(parseTestRunOutput(BUN).results)).toEqual({
      passed: 1,
      failed: 1,
      skipped: 1,
      total: 3,
    });
  });
});

const TREE = parseTestDeclarations([
  { path: 'src/a.test.ts', line: 1, preview: "describe('alpha', () => {" },
  { path: 'src/a.test.ts', line: 2, preview: "test('adds', () => {});" },
  { path: 'src/a.test.ts', line: 3, preview: "test('breaks', () => {});" },
  { path: 'src/b.test.ts', line: 2, preview: "test('adds', () => {});" },
  { path: 'src/b.test.ts', line: 3, preview: "test('unmentioned', () => {});" },
]);

describe('applyResultsToTree', () => {
  test('applies by label+suite, unmentioned stays unknown', () => {
    const outcome = applyResultsToTree(TREE, parseTestRunOutput(BUN).results);
    expect(outcome.applied).toBe(2);
    const alpha = outcome.nodes[0]?.children[0];
    expect(alpha?.children.map((n) => n.status)).toEqual(['passed', 'failed']);
    expect(outcome.nodes[1]?.children[1]?.status).toBe('unknown');
    // 'later' has no tree node: named, not invented.
    expect(outcome.issues.map((i) => i.code)).toEqual(['unmatched-result']);
  });
  test('ambiguous label without path/suite is refused by name', () => {
    const outcome = applyResultsToTree(TREE, [{ label: 'adds', suitePath: [], status: 'passed' }]);
    expect(outcome.applied).toBe(0);
    expect(outcome.issues[0]?.code).toBe('ambiguous-match');
  });
  test('result path disambiguates duplicate labels', () => {
    const outcome = applyResultsToTree(TREE, [
      { label: 'adds', suitePath: [], path: 'src/b.test.ts', status: 'failed', durationMs: 9 },
    ]);
    expect(outcome.applied).toBe(1);
    expect(outcome.nodes[1]?.children[0]?.status).toBe('failed');
    expect(outcome.nodes[1]?.children[0]?.durationMs).toBe(9);
  });
});

describe('compare / merge / rerun', () => {
  const before = parseTestRunOutput(BUN).results;
  const after = parseTestRunOutput(
    ['(pass) alpha > adds [1ms]', '(pass) alpha > breaks [1ms]', '(fail) fresh [1ms]'].join('\n'),
  ).results;
  test('classifies fixed, new, gone, stable', () => {
    const byLabel = new Map(compareTestRuns(before, after).map((c) => [c.label, c.comparison]));
    expect(byLabel.get('adds')).toBe('stable-pass');
    expect(byLabel.get('breaks')).toBe('fixed');
    expect(byLabel.get('fresh')).toBe('new');
    expect(byLabel.get('later')).toBe('gone');
    const regressed = compareTestRuns(after, before).find((c) => c.label === 'breaks');
    expect(regressed?.comparison).toBe('regressed');
  });
  test('merge keeps last status, attempts and flaky flag', () => {
    const merged = mergeTestRuns([before, after]);
    const breaks = merged.find((r) => r.label === 'breaks');
    expect(breaks?.status).toBe('passed');
    expect(breaks?.attempts).toBe(2);
    expect(breaks?.flaky).toBe(true);
    expect(merged.find((r) => r.label === 'adds')?.flaky).toBe(false);
  });
  test('rerunFailedLabels is exactly the observed failures', () => {
    expect(rerunFailedLabels(before)).toEqual(['breaks']);
    expect(rerunFailedLabels(after)).toEqual(['fresh']);
  });
});
