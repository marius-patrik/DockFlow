import { describe, expect, test } from 'bun:test';
import {
  coverageBadge,
  coverageGutterDecorations,
  coverageThresholdVerdict,
  directoryCoverage,
  type FileCoverage,
  mergeFileCoverage,
  nextUncoveredLine,
  parseLcov,
  summarizeCoverage,
  uncoveredRanges,
} from '../../../packages/client/src/lib/test-coverage';

const report = [
  'TN:',
  'SF:src/math.ts',
  'FN:1,add',
  'FN:5,unused',
  'FNDA:3,add',
  'FNDA:0,unused',
  'DA:1,3',
  'DA:2,3',
  'DA:3,0',
  'DA:4,0',
  'DA:5,0',
  'DA:6,1',
  'BRDA:6,0,0,1',
  'BRDA:6,0,1,-',
  'LF:6',
  'LH:3',
  'end_of_record',
  'SF:src/util.ts',
  'DA:1,1',
  'DA:2,1',
  'end_of_record',
  '',
].join('\n');

describe('test coverage (PLAN 45, vscode §13)', () => {
  test('parses files, lines, branches and functions', () => {
    const { files, issues } = parseLcov(report);
    expect(issues).toEqual([]);
    expect(files.map((f) => f.path)).toEqual(['src/math.ts', 'src/util.ts']);
    expect(files[0]?.lines).toHaveLength(6);
    expect(files[0]?.branches).toEqual([
      { line: 6, block: 0, branch: 0, taken: 1 },
      { line: 6, block: 0, branch: 1, taken: undefined },
    ]);
    expect(files[0]?.functions).toEqual([
      { name: 'add', line: 1, hits: 3 },
      { name: 'unused', line: 5, hits: 0 },
    ]);
  });

  test('summary recomputes percentages, worst file first', () => {
    const { files } = parseLcov(report);
    const summary = summarizeCoverage(files);
    expect(summary.files.map((f) => f.path)).toEqual(['src/math.ts', 'src/util.ts']);
    expect(summary.files[0]?.lines).toEqual({ covered: 3, total: 6, percent: 50 });
    expect(summary.files[0]?.branches.percent).toBe(50);
    expect(summary.files[0]?.functions.percent).toBe(50);
    expect(summary.lines).toEqual({ covered: 5, total: 8, percent: 62.5 });
    expect(coverageBadge(files[1] as FileCoverage)).toBe('100.0%');
  });

  test('gutter decorations mark covered, uncovered and partial lines', () => {
    const { files } = parseLcov(report);
    const decorations = coverageGutterDecorations(files[0] as FileCoverage);
    expect(decorations.map((d) => [d.line, d.state])).toEqual([
      [1, 'covered'],
      [2, 'covered'],
      [3, 'uncovered'],
      [4, 'uncovered'],
      [5, 'uncovered'],
      [6, 'partial'],
    ]);
    expect(decorations[0]?.hover).toBe('Covered (3 hits)');
    expect(decorations[2]?.hover).toBe('Not covered');
    expect(decorations[5]?.hover).toBe('Partially covered (1/2 branches)');
  });

  test('uncovered ranges collapse and navigation wraps', () => {
    const { files } = parseLcov(report);
    expect(uncoveredRanges(files[0] as FileCoverage)).toEqual([{ startLine: 3, endLine: 5 }]);
    expect(nextUncoveredLine(files[0] as FileCoverage, 3)).toBe(4);
    expect(nextUncoveredLine(files[0] as FileCoverage, 5)).toBe(3);
    expect(nextUncoveredLine(files[1] as FileCoverage, 0)).toBeUndefined();
  });

  test('merging runs adds hits so any covered run covers the line', () => {
    const first = parseLcov(report).files;
    const second = parseLcov(
      ['SF:src/math.ts', 'DA:3,2', 'DA:6,0', 'BRDA:6,0,1,4', 'end_of_record'].join('\n'),
    ).files;
    const merged = mergeFileCoverage([first, second]);
    const math = merged.find((f) => f.path === 'src/math.ts');
    expect(math?.lines.find((l) => l.line === 3)?.hits).toBe(2);
    expect(math?.lines.find((l) => l.line === 6)?.hits).toBe(1);
    expect(math?.branches.find((b) => b.branch === 1)?.taken).toBe(4);
    expect(coverageGutterDecorations(math as FileCoverage).at(-1)?.state).toBe('covered');
  });

  test('directory rollup and threshold verdict', () => {
    const { files } = parseLcov(report);
    expect(directoryCoverage(files)).toEqual([
      {
        directory: 'src',
        lines: { covered: 5, total: 8, percent: 62.5 },
        fileCount: 2,
      },
    ]);
    const verdict = coverageThresholdVerdict(files, 80);
    expect(verdict.ok).toBe(false);
    expect(verdict.failing.map((f) => f.path)).toEqual(['src/math.ts']);
    expect(coverageThresholdVerdict(files, 50).ok).toBe(true);
  });

  test('malformed records are named issues, never counted', () => {
    const { files, issues } = parseLcov(
      [
        'DA:1,1',
        'SF:src/a.ts',
        'DA:x,1',
        'DA:2',
        'BRDA:2,0,0',
        'FN:bad',
        'FNDA:x,fn',
        'DA:1,1',
      ].join('\n'),
    );
    expect(files[0]?.lines).toEqual([{ line: 1, hits: 1 }]);
    expect(issues.map((i) => i.code)).toEqual([
      'record-outside-file',
      'malformed-line-record',
      'malformed-line-record',
      'malformed-branch-record',
      'malformed-function-record',
      'malformed-function-record',
      'unterminated-file-section',
    ]);
    expect(parseLcov('').issues.map((i) => i.code)).toEqual(['empty-report']);
  });

  test('percent is 100 when nothing is instrumented (property)', () => {
    for (const total of [0, 1, 3, 7]) {
      const file = {
        path: 'x.ts',
        lines: Array.from({ length: total }, (_, i) => ({ line: i + 1, hits: 1 })),
        branches: [],
        functions: [],
      };
      const summary = summarizeCoverage([file]);
      expect(summary.lines.percent).toBe(100);
      expect(summary.branches.percent).toBe(100);
    }
  });
});
