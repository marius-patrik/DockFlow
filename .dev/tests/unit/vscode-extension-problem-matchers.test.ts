import { describe, expect, test } from 'bun:test';
import {
  createProblemMatcherSession,
  matchProblemOutput,
  parseProblemMatcherContributions,
} from '@/lib/vscode-extension-problem-matchers';

const MANIFEST = {
  contributes: {
    problemPatterns: [
      {
        name: 'gcc',
        regexp: '^(.*):(\\d+):(\\d+):\\s+(warning|error):\\s+(.*)$',
        file: 1,
        line: 2,
        character: 3,
        severity: 4,
        message: 5,
      },
    ],
    problemMatchers: [
      { name: 'gcc', label: 'GCC', owner: 'cpp', source: 'gcc', pattern: '$gcc' },
      {
        name: 'tsc-watch',
        owner: 'typescript',
        source: 'tsc',
        fileLocation: ['relative', '$' + '{workspaceFolder}'],
        pattern: {
          regexp: '^(.+)\\((\\d+),(\\d+)\\): error (TS\\d+): (.*)$',
          file: 1,
          line: 2,
          character: 3,
          code: 4,
          message: 5,
        },
        background: {
          activeOnStart: true,
          beginsPattern: 'File change detected',
          endsPattern: { regexp: 'Compilation complete' },
        },
      },
      {
        name: 'multi',
        pattern: [
          { regexp: '^In file (.*):$', file: 1 },
          { regexp: '^\\s+(\\d+):(\\d+) (.*)$', line: 1, character: 2, message: 3, loop: true },
        ],
      },
      {
        name: 'located',
        severity: 'warning',
        fileLocation: 'autoDetect',
        pattern: {
          regexp: '^([^:]+):([\\d,:]+) - (.*)$',
          file: 1,
          location: 2,
          message: 3,
        },
      },
    ],
  },
};

function matcher(name: string) {
  const { matchers, issues } = parseProblemMatcherContributions(MANIFEST);
  expect(issues).toEqual([]);
  const found = matchers.find((entry) => entry.name === name);
  if (!found) throw new Error(`matcher ${name} missing`);
  return found;
}

describe('problem matcher contributions', () => {
  test('parses named patterns and inline patterns', () => {
    const { matchers, issues } = parseProblemMatcherContributions(MANIFEST);
    expect(issues).toEqual([]);
    expect(matchers.map((entry) => entry.name)).toEqual(['gcc', 'tsc-watch', 'multi', 'located']);
    expect(matchers[0]?.owner).toBe('cpp');
    expect(matchers[1]?.background?.activeOnStart).toBe(true);
  });

  test('matches gcc-style lines with severity from the capture', () => {
    const problems = matchProblemOutput(
      matcher('gcc'),
      ['main.c:10:5: warning: unused variable', 'noise line', 'lib.c:2:1: error: boom'].join('\n'),
    );
    expect(problems).toEqual([
      {
        matcher: 'gcc',
        owner: 'cpp',
        source: 'gcc',
        file: 'main.c',
        line: 10,
        character: 5,
        endLine: 10,
        endCharacter: 5,
        message: 'unused variable',
        severity: 'warning',
        code: null,
      },
      {
        matcher: 'gcc',
        owner: 'cpp',
        source: 'gcc',
        file: 'lib.c',
        line: 2,
        character: 1,
        endLine: 2,
        endCharacter: 1,
        message: 'boom',
        severity: 'error',
        code: null,
      },
    ]);
  });

  test('relative fileLocation joins the workspace root and keeps the code', () => {
    const problems = matchProblemOutput(
      matcher('tsc-watch'),
      'src/a.ts(3,7): error TS2304: Cannot find name',
      {
        workspaceRoot: '/work/app',
      },
    );
    expect(problems[0]?.file).toBe('/work/app/src/a.ts');
    expect(problems[0]?.code).toBe('TS2304');
    expect(problems[0]?.severity).toBe('error');
  });

  test('multi-line looping pattern collects one problem per detail line', () => {
    const problems = matchProblemOutput(
      matcher('multi'),
      ['In file src/x.ts:', '  4:2 first', '  9:1 second', 'done'].join('\n'),
    );
    expect(problems.map((p) => [p.file, p.line, p.message])).toEqual([
      ['src/x.ts', 4, 'first'],
      ['src/x.ts', 9, 'second'],
    ]);
  });

  test('location group expands to line/character/end and autoDetect resolves', () => {
    const problems = matchProblemOutput(matcher('located'), 'src/y.ts:5,3,5,9 - careful', {
      workspaceRoot: '/work/app',
    });
    expect(problems[0]).toMatchObject({
      file: '/work/app/src/y.ts',
      line: 5,
      character: 3,
      endLine: 5,
      endCharacter: 9,
      severity: 'warning',
    });
    const absolute = matchProblemOutput(matcher('located'), '/abs/y.ts:1,1 - careful', {
      workspaceRoot: '/work/app',
    });
    expect(absolute[0]?.file).toBe('/abs/y.ts');
  });

  test('background session tracks begins/ends around problems', () => {
    const session = createProblemMatcherSession(matcher('tsc-watch'), { workspaceRoot: '/w' });
    expect(session.backgroundActive).toBe(true);
    expect(session.push('Compilation complete')).toEqual([]);
    expect(session.backgroundActive).toBe(false);
    expect(session.backgroundEnded).toBe(true);
    session.push('File change detected. Starting incremental compilation...');
    expect(session.backgroundActive).toBe(true);
    expect(session.backgroundEnded).toBe(false);
    expect(session.push('a.ts(1,1): error TS1005: expected')).toHaveLength(1);
    session.reset();
    expect(session.backgroundActive).toBe(true);
    expect(session.backgroundEnded).toBe(false);
  });

  test('invalid contributions are refused by name, valid ones still compile', () => {
    const { matchers, issues } = parseProblemMatcherContributions({
      contributes: {
        problemPatterns: [{ regexp: '^(.*)$', file: 1, message: 1 }],
        problemMatchers: [
          { name: 'ok', pattern: { regexp: '^(.*): (.*)$', file: 1, message: 2 } },
          { name: 'ok', pattern: { regexp: '^(.*): (.*)$', file: 1, message: 2 } },
          { name: 'bad-regex', pattern: { regexp: '([', file: 1, message: 1 } },
          { name: 'bad-group', pattern: { regexp: '^(.*)$', file: 1, message: 3 } },
          { name: 'unknown-ref', pattern: '$nope' },
          { name: 'no-message', pattern: { regexp: '^(.*)$', file: 1 } },
          { pattern: { regexp: '^(.*): (.*)$', file: 1, message: 2 } },
        ],
      },
    });
    expect(matchers.map((entry) => entry.name)).toEqual(['ok']);
    expect(issues.map((issue) => issue.path)).toEqual([
      'contributes.problemPatterns[0]',
      'contributes.problemMatchers[1]',
      'contributes.problemMatchers[2].pattern',
      'contributes.problemMatchers[3].pattern.message',
      'contributes.problemMatchers[4].pattern',
      'contributes.problemMatchers[5].pattern',
      'contributes.problemMatchers[6]',
    ]);
  });

  test('manifest without contributions yields no matchers and no issues', () => {
    expect(parseProblemMatcherContributions({})).toEqual({ matchers: [], issues: [] });
    expect(parseProblemMatcherContributions(null)).toEqual({ matchers: [], issues: [] });
  });
});
