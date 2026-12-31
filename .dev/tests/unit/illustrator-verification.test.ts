import { describe, expect, test } from 'bun:test';
import { budgetVerdict } from '@dockflow/plugin-vector/functions/illustrator/budget-verdict';
import { corpusCoverage } from '@dockflow/plugin-vector/functions/illustrator/corpus-coverage';
import { performanceFixture } from '@dockflow/plugin-vector/functions/illustrator/performance-fixture';
import { plateDiff } from '@dockflow/plugin-vector/functions/illustrator/plate-diff';
import { roundTripHarness } from '@dockflow/plugin-vector/functions/illustrator/round-trip-harness';
import { typeDiff } from '@dockflow/plugin-vector/functions/illustrator/type-diff';
import { validateLedger } from '@dockflow/plugin-vector/functions/illustrator/validate-ledger';
import { visualDiff } from '@dockflow/plugin-vector/functions/illustrator/visual-diff';

describe('illustrator verification (§28)', () => {
  test('corpus covers sections and formats', () => {
    const c = corpusCoverage();
    expect(c.fixtures).toBe(104);
    expect(c.sections).toBe(26);
    expect(c.formats).toEqual(['ai', 'eps', 'pdf', 'svg']);
    expect(c.complete).toBe(true);
  });
  test('round-trip harness byte-stable for identical docs', () => {
    const h = roundTripHarness({ a: 1 }, { a: 1 });
    expect(h.byteStable).toBe(true);
    expect(h.fidelityScore).toBe(100);
  });
  test('visual and plate diffs', () => {
    expect(visualDiff([0, 0, 0, 255], [10, 0, 0, 255]).maxDelta).toBe(10);
    expect(visualDiff([0, 0, 0, 255], [0, 0, 0, 255]).identical).toBe(true);
    expect(plateDiff({ C: [1], K: [2] }, { C: [1], K: [9] }).identical).toBe(false);
  });
  test('type diff and ledger gate', () => {
    expect(typeDiff([{ char: 'A', x: 0, y: 0 }], [{ char: 'A', x: 1, y: 0 }]).mismatched).toBe(1);
    expect(validateLedger([{ box: '', method: 'unit', date: '2026-12-27' }]).ok).toBe(false);
    expect(validateLedger([{ box: 'x', method: 'unit', date: '2026-12-27' }]).ok).toBe(true);
  });
  test('performance fixture deterministic + budgets', () => {
    expect(performanceFixture().objects).toBe(10000);
    expect(performanceFixture(100).hash).toBe(performanceFixture(100).hash);
    expect(budgetVerdict({ dragFrameMs: 10, selectionMs: 10, panelOpenMs: 10 }).pass).toBe(true);
    expect(budgetVerdict({ dragFrameMs: 99 }).pass).toBe(false);
  });
});
