import { describe, expect, test } from 'bun:test';
import { measureConstraints } from '../../../packages/lib/src/geometry-probe/measure-constraints';
import { summariseMeasurements } from '../../../packages/lib/src/geometry-probe/summarise-measurements';
import { VERDICT_FIXTURES } from '../../../packages/lib/src/geometry-probe/verdict-fixtures';

/**
 * #1867: verdict screenshots become geometry regression cases.
 * Every fixture's defect geometry must fail measurement and its
 * contract geometry must pass, so the panel-interior constraints
 * (clipping, overlap, min-size, centre, control symmetry) are
 * checked by CI instead of only by the maintainer's screen.
 */
describe('geometry verdict cases', () => {
  test('fixtures cover the verdict defect cluster', () => {
    expect(VERDICT_FIXTURES.map((f) => f.issue)).toEqual([
      '#1844',
      '#1837',
      '#1826',
      '#1842',
      '#1827',
      '#1744',
      '#1863',
      '#1864',
    ]);
  });

  for (const fixture of VERDICT_FIXTURES) {
    test(`${fixture.id} (${fixture.issue}): defect fails, contract passes`, () => {
      const before = measureConstraints(fixture.before);
      expect(before.length).toBeGreaterThan(0);
      expect(before.every((m) => m.status === 'fail')).toBe(true);

      const after = measureConstraints(fixture.after);
      expect(after.length).toBe(before.length);
      expect(after.every((m) => m.status === 'pass')).toBe(true);
      expect(summariseMeasurements(after).counts.fail).toBe(0);
    });
  }

  test('measured values name the defect size in px', () => {
    const byId = new Map(VERDICT_FIXTURES.map((f) => [f.id, f]));
    const value = (id: string) => {
      const fixture = byId.get(id);
      if (!fixture) throw new Error(`missing fixture ${id}`);
      return measureConstraints(fixture.before)[0]?.value;
    };
    expect(value('kicad-label-clipped')).toBe(12);
    expect(value('breadcrumb-overlap')).toBe(6);
    expect(value('rail-off-centre-scrollbar')).toBe(-5);
    expect(value('switch-thumb-asymmetry')).toBeCloseTo(8);
    expect(value('settings-separator-asymmetry')).toBe(16);
  });
});
