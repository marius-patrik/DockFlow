import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const css = readFileSync(
  path.resolve(import.meta.dir, '../../../packages/client/src/tabular-numbers.css'),
  'utf8',
);

describe('tabular numbers (UX row 42)', () => {
  test('base rule covers tables, clocks, status and numeric inputs', () => {
    const rule = css.match(/table,\s*time,[\s\S]*?\{([^}]*)\}/);
    expect(rule).not.toBeNull();
    expect(rule?.[0]).toContain('[data-shell-region="statusbar"]');
    expect(rule?.[0]).toContain('[data-status-segment]');
    expect(rule?.[0]).toContain('input[type="number"]');
    expect(rule?.[1]).toContain('font-variant-numeric: tabular-nums');
  });
});
