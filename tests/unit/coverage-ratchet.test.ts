import { describe, expect, test } from 'bun:test';
import { compareCoverage, coverageFloors, parseLcov } from '../../scripts/coverage-ratchet';

const LCOV = [
  'SF:src/lib/a.ts',
  'FNF:4',
  'FNH:3',
  'LF:100',
  'LH:80',
  'end_of_record',
  'SF:tests/unit/a.test.ts',
  'FNF:10',
  'FNH:10',
  'LF:50',
  'LH:50',
  'end_of_record',
  'SF:src/lib/b.ts',
  'FNF:6',
  'FNH:6',
  'LF:100',
  'LH:90',
  'end_of_record',
].join('\n');

describe('coverage ratchet', () => {
  test('parseLcov sums weighted totals and excludes test files', () => {
    expect(parseLcov(LCOV)).toEqual({
      files: 2,
      linesFound: 200,
      linesHit: 170,
      functionsFound: 10,
      functionsHit: 9,
    });
  });

  test('coverageFloors rounds down so the floor never flakes upward', () => {
    expect(coverageFloors(parseLcov(LCOV))).toEqual({
      linesPct: 85,
      functionsPct: 90,
    });
    expect(
      coverageFloors({
        files: 1,
        linesFound: 3,
        linesHit: 2,
        functionsFound: 0,
        functionsHit: 0,
      }),
    ).toEqual({ linesPct: 66.66, functionsPct: 100 });
  });

  test('compareCoverage fails drops beyond slack, warns on rises', () => {
    const baseline = { linesPct: 85, functionsPct: 90 };
    expect(compareCoverage(baseline, baseline)).toEqual({
      failures: [],
      warnings: [],
    });
    expect(compareCoverage({ linesPct: 84.8, functionsPct: 90 }, baseline).failures).toEqual([]);
    expect(compareCoverage({ linesPct: 84, functionsPct: 89 }, baseline).failures).toHaveLength(2);
    expect(compareCoverage({ linesPct: 86, functionsPct: 90 }, baseline).warnings).toHaveLength(1);
  });
});
