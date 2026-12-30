import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { auditSourcePinFiles } from '../../scripts/source-pin-audit';

/**
 * Zero gate for PLAN 34 (source-snippet test pins purged).
 * A source pin is a unit test that reads a file from disk and asserts
 * on text snippets of it instead of behaviour, a registry, or real
 * output. The count comes from the source-pin classifier
 * (.dev/scripts/source-pin-audit.ts): only assertions on source text
 * count, so behavioural toContain on real output (SQL strings, audit
 * errors, rendered text) never trips this gate, and pins written
 * through a local `read()` helper count just like raw readFileSync.
 * Measured 2026-12-30 with that classifier: 0 pins in 0 files.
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
    const files = readdirSync(unitDir)
      .filter((name) => name.endsWith('.test.ts') && !EXCLUDED.has(name))
      .sort()
      .map((name) => ({ path: name, text: readFileSync(path.join(unitDir, name), 'utf8') }));
    const audit = auditSourcePinFiles(files);
    expect(audit.totals.snippetPins).toBeLessThanOrEqual(PIN_BUDGET);
    expect(audit.totals.filesWithPins).toBeLessThanOrEqual(FILE_BUDGET);
  });
});
