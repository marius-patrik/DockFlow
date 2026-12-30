import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { auditSourcePinFiles } from '../../scripts/source-pin-audit';

/**
 * Burn-down gate for PLAN 34 (purge source-snippet test pins).
 * A source pin is a unit test that reads a file from disk and asserts
 * on text snippets of it instead of behaviour, a registry, or real
 * output. The count comes from the source-pin classifier
 * (.dev/scripts/source-pin-audit.ts): only assertions on source text
 * count, so behavioural toContain on real output (SQL strings, audit
 * errors, rendered text) never trips this gate, and pins written
 * through a local `read()` helper count just like raw readFileSync.
 * Measured 2026-12-30 with that classifier: 164 pins in 40 files
 * (239 in 44 before the version/backup, ensure-stack, db-constraints
 * and console-errors tranche; 463 in 63 before the CSS tranche).
 * The budget only ever goes down: replacing a class of pins lowers
 * both numbers in the same change, and a new pin fails this gate.
 * This file and source-pin-audit.test.ts are excluded: the audit
 * test's fixture literals are example pins, not real ones.
 */
const PIN_BUDGET = 164;
const FILE_BUDGET = 40;

const unitDir = import.meta.dir;
const EXCLUDED = new Set(['source-pin-budget.test.ts', 'source-pin-audit.test.ts']);

describe('source-snippet test pin budget (PLAN 34)', () => {
  test('pin count and file count stay at or below the burn-down budget', () => {
    const files = readdirSync(unitDir)
      .filter((name) => name.endsWith('.test.ts') && !EXCLUDED.has(name))
      .sort()
      .map((name) => ({ path: name, text: readFileSync(path.join(unitDir, name), 'utf8') }));
    const audit = auditSourcePinFiles(files);
    expect(audit.totals.snippetPins).toBeLessThanOrEqual(PIN_BUDGET);
    expect(audit.totals.filesWithPins).toBeLessThanOrEqual(FILE_BUDGET);
  });
});
