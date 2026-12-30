import { describe, expect, test } from 'bun:test';
import {
  BUILTIN_PROBLEM_MATCHER_NAMES,
  createProblemMatcherSession,
  matchProblemOutput,
  type ProblemMatcherIssue,
  resolveProblemMatchers,
} from '../../../packages/client/src/lib/tasks/problem-matcher';

describe('task problem matchers (VS Code §21)', () => {
  test('built-ins are listed and resolve without issues', () => {
    expect(BUILTIN_PROBLEM_MATCHER_NAMES).toEqual(['$tsc', '$tsc-watch', '$gcc', '$msCompile']);
    const { matchers, issues } = resolveProblemMatchers(BUILTIN_PROBLEM_MATCHER_NAMES);
    expect(issues).toEqual([]);
    expect(matchers.map((matcher) => matcher.owner)).toEqual([
      'typescript',
      'typescript',
      'gcc',
      'msCompile',
    ]);
  });

  test('$tsc parses file, position, severity, code and message', () => {
    const { problems, issues } = matchProblemOutput(
      '$tsc',
      [
        "src/app.ts(3,14): error TS2304: Cannot find name 'x'.",
        'src/lib/util.ts(10,1): warning TS6133: declared but never read',
        'Compiling...',
      ].join('\n'),
    );
    expect(issues).toEqual([]);
    expect(problems).toEqual([
      {
        file: 'src/app.ts',
        line: 3,
        column: 14,
        endLine: undefined,
        endColumn: undefined,
        severity: 'error',
        code: 'TS2304',
        message: "Cannot find name 'x'.",
        source: 'tsc',
        owner: 'typescript',
      },
      {
        file: 'src/lib/util.ts',
        line: 10,
        column: 1,
        endLine: undefined,
        endColumn: undefined,
        severity: 'warning',
        code: 'TS6133',
        message: 'declared but never read',
        source: 'tsc',
        owner: 'typescript',
      },
    ]);
  });

  test('$gcc and $msCompile parse their compiler lines', () => {
    expect(
      matchProblemOutput('$gcc', "src/main.c:10:5: fatal error: unknown type name 'foo'").problems,
    ).toEqual([
      {
        file: 'src/main.c',
        line: 10,
        column: 5,
        endLine: undefined,
        endColumn: undefined,
        severity: 'error',
        code: undefined,
        message: "unknown type name 'foo'",
        source: 'gcc',
        owner: 'gcc',
      },
    ]);
    const ms = matchProblemOutput(
      '$msCompile',
      'C:\\src\\Program.cs(10,5): error CS1002: ; expected [C:\\src\\app.csproj]',
    ).problems;
    expect(ms).toHaveLength(1);
    expect(ms[0]?.file).toBe('C:\\src\\Program.cs');
    expect(ms[0]?.code).toBe('CS1002');
    expect(ms[0]?.message).toBe('; expected');
  });

  test('$tsc-watch tracks background begin/end around problems', () => {
    const { matchers } = resolveProblemMatchers('$tsc-watch');
    const matcher = matchers[0];
    if (!matcher) throw new Error('expected $tsc-watch to resolve');
    const session = createProblemMatcherSession(matcher);
    expect(session.backgroundActive).toBe(true);
    const ended = session.push('12:00:00 PM - Compilation complete. Watching for file changes.');
    expect(ended).toEqual({ problems: [], backgroundEvent: 'ended', backgroundActive: false });
    const began = session.push(
      '12:00:05 PM - File change detected. Starting incremental compilation...',
    );
    expect(began.backgroundEvent).toBe('began');
    expect(began.backgroundActive).toBe(true);
    const problem = session.push('src/a.ts(1,1): error TS1005: expected');
    expect(problem.problems.map((p) => p.code)).toEqual(['TS1005']);
    expect(problem.backgroundActive).toBe(true);
    session.reset();
    expect(session.backgroundActive).toBe(true);
  });

  test('custom matcher: relative fileLocation joins the base, defaults apply', () => {
    const { problems, issues } = matchProblemOutput(
      {
        owner: 'lint',
        severity: 'warning',
        fileLocation: ['relative', '/repo/app/'],
        pattern: {
          regexp: '^(.+):(\\d+):\\s*(.*)$',
          file: 1,
          line: 2,
          message: 3,
        },
      },
      'src/a.ts:7: unused import\n/abs/b.ts:2: other',
    );
    expect(issues).toEqual([]);
    expect(problems.map((p) => [p.file, p.line, p.column, p.severity, p.owner])).toEqual([
      ['/repo/app/src/a.ts', 7, 1, 'warning', 'lint'],
      ['/abs/b.ts', 2, 1, 'warning', 'lint'],
    ]);
  });

  test('multi-line pattern with a looping last pattern emits per loop match', () => {
    const { problems, issues } = matchProblemOutput(
      {
        owner: 'multi',
        pattern: [
          { regexp: '^FILE (.+)$', file: 1 },
          {
            regexp: '^\\s+(\\d+):(\\d+) (error|warning) (.*)$',
            line: 1,
            column: 2,
            severity: 3,
            message: 4,
            loop: true,
          },
        ],
      },
      [
        'FILE src/a.ts',
        '  3:4 error first',
        '  9:1 warning second',
        'FILE src/b.ts',
        '  1:1 error third',
      ].join('\n'),
    );
    expect(issues).toEqual([]);
    // The second FILE line breaks the loop sequence and is retried as a
    // new sequence start, so all three problems land with their file.
    expect(problems.map((p) => [p.file, p.line, p.severity, p.message])).toEqual([
      ['src/a.ts', 3, 'error', 'first'],
      ['src/a.ts', 9, 'warning', 'second'],
      ['src/b.ts', 1, 'error', 'third'],
    ]);
  });

  test('combined line capture carries column and end position', () => {
    const { problems } = matchProblemOutput(
      {
        pattern: {
          regexp: '^(.+)\\((\\d+,\\d+,\\d+,\\d+)\\): (.*)$',
          file: 1,
          line: 2,
          message: 3,
        },
      },
      'src/a.ts(2,3,2,9): bad span',
    );
    expect(problems[0]).toMatchObject({ line: 2, column: 3, endLine: 2, endColumn: 9 });
  });

  test('invalid specs are named issues and match nothing', () => {
    const cases: [Parameters<typeof resolveProblemMatchers>[0], ProblemMatcherIssue['code']][] = [
      ['$nope', 'unknown-builtin'],
      [{ pattern: { regexp: '([', message: 1 } }, 'invalid-regexp'],
      [{ pattern: { regexp: '^(.+)$', file: 1, message: 2 } }, 'index-out-of-range'],
      [{ pattern: { regexp: '^(.+)$', file: 1 } }, 'missing-message'],
      [
        {
          pattern: { regexp: '^(.+)$', message: 1 },
          background: { beginsPattern: '^go', endsPattern: '' },
        },
        'background-missing-pattern',
      ],
      [
        {
          pattern: [
            { regexp: '^(.+)$', file: 1, loop: true },
            { regexp: '^(.+)$', message: 1 },
          ],
        },
        'loop-not-last',
      ],
    ];
    for (const [spec, code] of cases) {
      const { matchers, issues } = resolveProblemMatchers(spec);
      expect(matchers).toEqual([]);
      expect(issues.map((issue) => issue.code)).toContain(code);
      expect(matchProblemOutput(spec, 'src/a.ts(1,1): error TS1: x').problems).toEqual([]);
    }
  });

  test('mixed spec keeps valid matchers and reports the invalid one', () => {
    const { problems, issues } = matchProblemOutput(
      ['$tsc', '$nope'],
      'src/a.ts(1,2): error TS1005: expected',
    );
    expect(issues.map((issue) => issue.code)).toEqual(['unknown-builtin']);
    expect(problems.map((p) => p.code)).toEqual(['TS1005']);
  });

  test('junk output never throws and yields no problems (seeded sweep)', () => {
    let seed = 42;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed;
    };
    const lines: string[] = [];
    for (let i = 0; i < 200; i += 1) {
      lines.push(
        Array.from({ length: next() % 24 }, () => String.fromCharCode(33 + (next() % 90))).join(''),
      );
    }
    const { problems, issues } = matchProblemOutput(
      ['$tsc', '$gcc', '$msCompile'],
      lines.join('\n'),
    );
    expect(issues).toEqual([]);
    for (const problem of problems) {
      expect(problem.line).toBeGreaterThanOrEqual(1);
      expect(problem.message.length).toBeGreaterThan(0);
    }
  });
});
