import { describe, expect, test } from 'bun:test';
import {
  BUILTIN_PROBLEM_MATCHERS,
  captureGroupCount,
  dedupeProblems,
  parseProblemMatcher,
  resolveProblemFile,
  resolveProblemMatchers,
  scanProblemOutput,
  scanWithProblemMatchers,
  sortProblems,
  summarizeProblems,
} from '../../../packages/client/src/lib/tasks/problem-matchers';

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('expected a value');
  return value;
}

describe('task problem matchers (VS Code §21/§20)', () => {
  test('capture group counting compiles or refuses', () => {
    expect(captureGroupCount(String.raw`^(\w+):(\d+)$`)).toBe(2);
    expect(captureGroupCount('(?:a)(b)')).toBe(1);
    expect(captureGroupCount('([')).toBe(-1);
  });

  test('$tsc extracts file, location, severity, code and message', () => {
    const { matchers, issues } = resolveProblemMatchers('$tsc');
    expect(issues).toEqual([]);
    const result = scanProblemOutput(
      must(matchers[0]),
      [
        "src/main.ts(42,7): error TS2304: Cannot find name 'foo'.",
        'src/util.ts(3): warning TS6133: declared but never read',
        'Found 2 errors in 2 files.',
      ],
      { cwd: '/repo' },
    );
    expect(result.cycles).toBe(1);
    expect(result.problems).toEqual([
      {
        owner: 'typescript',
        source: 'ts',
        file: '/repo/src/main.ts',
        line: 42,
        column: 7,
        endLine: 42,
        endColumn: 7,
        severity: 'error',
        code: 'TS2304',
        message: "Cannot find name 'foo'.",
      },
      {
        owner: 'typescript',
        source: 'ts',
        file: '/repo/src/util.ts',
        line: 3,
        column: 1,
        endLine: 3,
        endColumn: 1,
        severity: 'warning',
        code: 'TS6133',
        message: 'declared but never read',
      },
    ]);
  });

  test('$gcc and $msCompile and $eslint-compact parse their real line shapes', () => {
    const gcc = scanProblemOutput(must(BUILTIN_PROBLEM_MATCHERS.$gcc), [
      '/src/main.cpp:10:5: warning: unused variable',
      'C:\\src\\main.cpp:11:1: error: expected semicolon',
    ]).problems;
    expect(gcc.map((p) => [p.file, p.line, p.column, p.severity])).toEqual([
      ['/src/main.cpp', 10, 5, 'warning'],
      ['C:\\src\\main.cpp', 11, 1, 'error'],
    ]);
    const ms = scanProblemOutput(must(BUILTIN_PROBLEM_MATCHERS.$msCompile), [
      '  Program.cs(12,9): error CS1002: ; expected',
    ]).problems;
    expect(ms[0]).toMatchObject({ line: 12, column: 9, code: 'CS1002', severity: 'error' });
    const eslint = scanProblemOutput(must(BUILTIN_PROBLEM_MATCHERS['$eslint-compact']), [
      '/repo/a.js: line 4, col 2, Error - Unexpected var. (no-var)',
    ]).problems;
    expect(eslint[0]).toMatchObject({
      file: '/repo/a.js',
      line: 4,
      column: 2,
      severity: 'error',
      code: 'no-var',
      message: 'Unexpected var.',
    });
  });

  test('$tsc-watch cycles replace previous problems and gate on watching', () => {
    const matcher = must(BUILTIN_PROBLEM_MATCHERS['$tsc-watch']);
    const result = scanProblemOutput(matcher, [
      'src/a.ts(1,1): error TS1000: first cycle',
      'Compilation complete. Watching for file changes.',
      'src/b.ts(2,2): error TS1001: outside a cycle, ignored',
      'File change detected. Starting incremental compilation...',
      'src/c.ts(3,3): error TS1002: second cycle',
      'Compilation complete. Watching for file changes.',
    ]);
    expect(result.cycles).toBe(2);
    expect(result.watching).toBe(false);
    expect(result.problems.map((p) => p.message)).toEqual(['second cycle']);
  });

  test('custom matcher validation names every defect and refuses the matcher', () => {
    const bad = parseProblemMatcher({
      severity: 'fatal',
      fileLocation: ['relative'],
      pattern: { regexp: '^(.+)$', file: 9, loop: 'yes' },
      background: { beginsPattern: '([' },
    });
    expect(bad.matcher).toBeNull();
    expect(bad.issues).toEqual([
      'problemMatcher: owner is required',
      'problemMatcher: severity must be error, warning or info',
      'problemMatcher: fileLocation must be "absolute", "relative" or ["relative", path]',
      'problemMatcher: pattern.file must be a capture group index 1..1',
      'problemMatcher: pattern.file is required',
      'problemMatcher: pattern.message is required',
      'problemMatcher: pattern needs location or line',
      'problemMatcher: pattern.loop must be a boolean',
      'problemMatcher: background.beginsPattern must be a valid regexp',
      'problemMatcher: background.endsPattern must be a valid regexp',
    ]);
  });

  test('unknown built-in names are named issues, known ones still resolve', () => {
    const { matchers, issues } = resolveProblemMatchers(['$tsc', '$nope', 42]);
    expect(matchers.map((m) => m.owner)).toEqual(['typescript']);
    expect(issues).toEqual([
      'problemMatcher[1]: unknown built-in problem matcher "$nope"',
      'problemMatcher[2]: must be an object or "$name"',
    ]);
  });

  test('multi-line loop pattern emits one problem per repeated line', () => {
    const { matchers, issues } = resolveProblemMatchers({
      owner: 'custom',
      source: 'lint',
      pattern: [
        { regexp: '^FILE (.+)$', file: 1 },
        {
          regexp: String.raw`^\s+(\d+):(\d+) (error|warning) (.+)$`,
          line: 1,
          column: 2,
          severity: 3,
          message: 4,
          loop: true,
        },
      ],
    });
    expect(issues).toEqual([]);
    const result = scanProblemOutput(must(matchers[0]), [
      'FILE src/a.ts',
      '  4:2 error bad thing',
      '  9:1 warning meh',
      'done',
    ]);
    expect(result.problems.map((p) => [p.file, p.line, p.column, p.severity, p.message])).toEqual([
      ['src/a.ts', 4, 2, 'error', 'bad thing'],
      ['src/a.ts', 9, 1, 'warning', 'meh'],
    ]);
  });

  test('fileLocation resolution: relative base, cwd, absolute passthrough', () => {
    expect(resolveProblemFile('src/a.ts', ['relative', '/repo/pkg'], '/elsewhere')).toBe(
      '/repo/pkg/src/a.ts',
    );
    expect(resolveProblemFile('./src/a.ts', 'relative', '/repo/')).toBe('/repo/src/a.ts');
    expect(resolveProblemFile('/abs/a.ts', 'relative', '/repo')).toBe('/abs/a.ts');
    expect(resolveProblemFile('src/a.ts', 'absolute', '/repo')).toBe('src/a.ts');
    expect(resolveProblemFile('C:\\src\\a.ts', undefined, '/repo')).toBe('C:\\src\\a.ts');
  });

  test('same-owner matchers replace, dedupe/sort/summarize are exact', () => {
    const lines = [
      'src/b.ts(1,1): warning TS1: w',
      'src/a.ts(5,1): error TS2: e',
      'src/a.ts(5,1): error TS2: e',
    ];
    const { matchers } = resolveProblemMatchers(['$tsc', '$tsc']);
    const problems = scanWithProblemMatchers(matchers, lines, { cwd: '/r' });
    expect(problems).toHaveLength(3);
    const deduped = dedupeProblems(problems);
    expect(deduped).toHaveLength(2);
    expect(sortProblems(deduped).map((p) => p.severity)).toEqual(['error', 'warning']);
    expect(summarizeProblems(deduped)).toEqual({ error: 1, warning: 1, information: 0 });
  });

  test('matcher severity is the default when the pattern captures none', () => {
    const result = scanProblemOutput(must(BUILTIN_PROBLEM_MATCHERS.$lessCompile), [
      '/repo/style.less [12:3]: Unrecognised input',
    ]);
    expect(result.problems[0]).toMatchObject({
      file: '/repo/style.less',
      line: 12,
      column: 3,
      severity: 'error',
      code: null,
    });
  });
});
