import { describe, expect, test } from 'bun:test';
import { auditCatalogueFloors } from '../../scripts/catalogue-floor-audit';

describe('catalogue floor classifier (PLAN 35)', () => {
  test('numeric length/size floors with effective minimum 3+ count', () => {
    const audit = auditCatalogueFloors([
      {
        path: 'a.test.ts',
        text: [
          'expect(tools.length).toBeGreaterThanOrEqual(60);',
          'expect(ids.size).toBeGreaterThan(2);',
          'expect(rows.length).toBeGreaterThan(\n  5,\n);',
          'expect(hits.length).toBeGreaterThan(50 - 1);',
        ].join('\n'),
      },
    ]);
    expect(audit.totals).toEqual({ files: 1, filesWithFloors: 1, floors: 4 });
  });

  test('non-emptiness, pairs, relationships and exact counts stay', () => {
    const audit = auditCatalogueFloors([
      {
        path: 'b.test.ts',
        text: [
          'expect(rows.length).toBeGreaterThan(0);',
          'expect(pair.length).toBeGreaterThanOrEqual(2);',
          'expect(merged.length).toBeGreaterThan(single.length);',
          'expect(tools.length).toBe(60);',
          'expect(score).toBeGreaterThan(90);',
        ].join('\n'),
      },
    ]);
    expect(audit.totals).toEqual({ files: 1, filesWithFloors: 0, floors: 0 });
    expect(audit.files).toEqual([]);
  });

  test('boolean, intermediate and hidden-threshold floors count (row 4)', () => {
    const audit = auditCatalogueFloors([
      {
        path: 'forms.test.ts',
        text: [
          'expect(tools.length >= 60).toBe(true);',
          'expect(60 <= tools.length).toBe(true);',
          'const n = tools.length;',
          'expect(n).toBeGreaterThanOrEqual(60);',
          'const { length: count } = tools;',
          'expect(count >= 10).toBe(true);',
          'const MIN_TOOLS = 60;',
          'expect(tools.length).toBeGreaterThanOrEqual(MIN_TOOLS);',
          'expect(tools.length).toBeGreaterThanOrEqual(IMPORTED_MINIMUM);',
          'expect(tools.length).toBeGreaterThanOrEqual(50 + 10);',
          'expect(tools.length).toBeGreaterThan(30 * 2);',
          // Relationships and shape checks stay exempt.
          'expect(merged.length).toBeGreaterThan(single.length);',
          'expect(rows.length > 0).toBe(true);',
          'expect(pair.length >= 2).toBe(true);',
          'const m = rows.length;',
          'expect(m).toBeGreaterThan(0);',
        ].join('\n'),
      },
    ]);
    expect(audit.totals).toEqual({ files: 1, filesWithFloors: 1, floors: 8 });
  });

  test('files sort worst first', () => {
    const audit = auditCatalogueFloors([
      { path: 'small.test.ts', text: 'expect(a.length).toBeGreaterThan(9);' },
      {
        path: 'big.test.ts',
        text: 'expect(a.length).toBeGreaterThan(9); expect(b.size).toBeGreaterThanOrEqual(4);',
      },
    ]);
    expect(audit.files.map((file) => file.path)).toEqual(['big.test.ts', 'small.test.ts']);
  });
});
