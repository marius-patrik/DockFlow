import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { auditSourcePinFiles } from '../../scripts/audit-source-pin-files';

/**
 * Zero gate for PLAN 34 (source-snippet test pins purged).
 * A source pin is a unit test that reads a file from disk and asserts
 * on text snippets of it instead of behaviour, a registry, or real
 * output. The count comes from the source-pin classifier
 * (.dev/scripts/source-pin-audit.ts): only assertions on source text
 * count, so behavioural toContain on real output (SQL strings, audit
 * errors, rendered text) never trips this gate, and pins written
 * through a local `read()` helper count just like raw readFileSync.
 * Measured 2026-12-30 with that classifier: 0 pins in 0 files
 * (row-3 audit: the wider classifier found 53 pins in 22 files,
 * including 7 the old classifier already counted; all replaced
 * class by class — parsed SQL statements, JSX usage order, parsed
 * import lines, parsed YAML, rendered icons).
 * Tests assert behaviour, registries, parsed structure
 * (ts-structure / css-rules) or parsed output (SQL segments, YAML,
 * TOML, conf, markdown links) instead; a new pin fails this gate.
 * This file and source-pin-audit.test.ts are excluded: the audit
 * test's fixture literals are example pins, not real ones.
 */
const PIN_BUDGET = 0;
const FILE_BUDGET = 0;

const unitDir = import.meta.dir;
const EXCLUDED = new Set(['source-pin-budget.test.ts', 'source-pin-audit.test.ts']);

describe('source-snippet test pin budget (PLAN 34)', () => {
  test('pin count and file count stay at zero', () => {
    const acceptanceDir = path.join(unitDir, '..', 'acceptance');
    const files = [
      ...readdirSync(unitDir)
        .filter((name) => name.endsWith('.test.ts') && !EXCLUDED.has(name))
        .sort()
        .map((name) => ({ path: name, text: readFileSync(path.join(unitDir, name), 'utf8') })),
      // Row 3: acceptance tests are frozen, not exempt — a pin there
      // fails here and is fixed through the acceptance process.
      ...readdirSync(acceptanceDir)
        .filter((name) => name.endsWith('.test.ts'))
        .sort()
        .map((name) => ({
          path: `acceptance/${name}`,
          text: readFileSync(path.join(acceptanceDir, name), 'utf8'),
        })),
    ];
    const audit = auditSourcePinFiles(files);
    expect(audit.totals.snippetPins).toBe(PIN_BUDGET);
    expect(audit.totals.filesWithPins).toBe(FILE_BUDGET);
  }, 60_000);
});
