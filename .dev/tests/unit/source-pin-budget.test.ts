import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Burn-down gate for PLAN 34 (purge source-snippet test pins).
 * A source pin is a unit test that reads a file from disk and asserts
 * on text snippets of it instead of behaviour, a registry, or real
 * output. Measured 2026-12-29 before this slice: 676 pins in 80
 * files; after purging the settings-schema class: 671 in 79.
 * The budget only ever goes down: replacing a class of pins lowers
 * both numbers in the same change, and new pins fail this gate.
 */
const PIN_BUDGET = 671;
const FILE_BUDGET = 79;

const unitDir = import.meta.dir;

function measureSourcePins(): { pins: number; files: number } {
  let pins = 0;
  let files = 0;
  for (const name of readdirSync(unitDir)) {
    if (!name.endsWith('.test.ts') || name === 'source-pin-budget.test.ts') continue;
    const text = readFileSync(path.join(unitDir, name), 'utf8');
    if (!text.includes('readFileSync')) continue;
    const found = text.match(/\.(?:toContain|toMatch)\(/g)?.length ?? 0;
    if (found > 0) {
      files += 1;
      pins += found;
    }
  }
  return { pins, files };
}

describe('source-snippet test pin budget (PLAN 34)', () => {
  test('pin count and file count stay at or below the burn-down budget', () => {
    const measured = measureSourcePins();
    expect(measured.pins).toBeLessThanOrEqual(PIN_BUDGET);
    expect(measured.files).toBeLessThanOrEqual(FILE_BUDGET);
  });
});
