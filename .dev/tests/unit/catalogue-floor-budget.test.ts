import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { auditCatalogueFloors } from '../../scripts/catalogue-floor-audit';

/**
 * Burn-down gate for PLAN 35 (replace catalogue floors with ID-set
 * checks). A catalogue floor asserts a collection is at least N long
 * instead of asserting the exact ID set; the structural definition
 * (numeric length/size floor, effective minimum 3+) lives in
 * .dev/scripts/catalogue-floor-audit.ts, so non-emptiness and
 * relationship assertions never trip this gate. The budget only ever
 * goes down: replacing a tranche of floors with exact ID sets lowers
 * both numbers in the same change, and a new catalogue floor fails.
 * This file and catalogue-floor-audit.test.ts are excluded: the
 * audit test's fixture literals are example floors, not real ones.
 */
const FLOOR_BUDGET = 0;
const FILE_BUDGET = 0;

const unitDir = import.meta.dir;
const EXCLUDED = new Set(['catalogue-floor-budget.test.ts', 'catalogue-floor-audit.test.ts']);

describe('catalogue floor budget (PLAN 35)', () => {
  test('floor count and file count stay at or below the burn-down budget', () => {
    const acceptanceDir = path.join(unitDir, '..', 'acceptance');
    const files = [
      ...readdirSync(unitDir)
        .filter((name) => name.endsWith('.test.ts') && !EXCLUDED.has(name))
        .sort()
        .map((name) => ({ path: name, text: readFileSync(path.join(unitDir, name), 'utf8') })),
      // Row 4: acceptance tests are frozen, not exempt.
      ...readdirSync(acceptanceDir)
        .filter((name) => name.endsWith('.test.ts'))
        .sort()
        .map((name) => ({
          path: `acceptance/${name}`,
          text: readFileSync(path.join(acceptanceDir, name), 'utf8'),
        })),
    ];
    const audit = auditCatalogueFloors(files);
    expect(audit.totals.floors).toBe(FLOOR_BUDGET);
    expect(audit.totals.filesWithFloors).toBe(FILE_BUDGET);
  }, 60_000);
});
