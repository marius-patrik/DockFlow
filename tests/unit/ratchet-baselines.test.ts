import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../..');

// One canonical baseline per gate (row 49): the YAML-swap left stale
// JSON/YAML duplicates that no script reads; they drift silently and
// mislead shrink decisions. Canonical files are the ones the gate
// scripts open (scripts/ratchets.ts, dead-code.ts, contrast-audit.ts,
// theme-drift.ts).
const STALE_DUPLICATES = [
  'ratchets-baseline.json',
  'knip-baseline.yaml',
  'scripts/contrast-baseline.json',
  'theme-drift-baseline.json',
];
const CANONICAL = [
  'ratchets-baseline.yaml',
  'knip-baseline.json',
  'scripts/contrast-baseline.yaml',
  'theme-drift-baseline.yaml',
];

describe('ratchet baselines', () => {
  test('exactly one canonical baseline per gate', () => {
    for (const file of CANONICAL) expect(existsSync(path.join(root, file))).toBe(true);
    for (const file of STALE_DUPLICATES) expect(existsSync(path.join(root, file))).toBe(false);
  });

  test('eslint suppressions stay at zero (Biome is the linter)', () => {
    const baseline = readFileSync(path.join(root, 'ratchets-baseline.yaml'), 'utf8');
    expect(baseline).toContain('eslintDisable: 0');
  });
});
