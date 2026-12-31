import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseCss } from '../../scripts/css-rules';

const sheet = parseCss(
  readFileSync(
    path.resolve(import.meta.dir, '../../../packages/client/src/tabular-numbers.css'),
    'utf8',
  ),
);

describe('tabular numbers (UX row 42)', () => {
  test('base rule covers tables, clocks, status and numeric inputs', () => {
    const tabularRules = sheet.rules.filter(
      (rule) => rule.declarations['font-variant-numeric'] === 'tabular-nums',
    );
    expect(tabularRules).toHaveLength(1);
    expect(tabularRules[0]?.context).toEqual(['@layer base']);
    expect(tabularRules[0]?.selectors).toEqual([
      'table',
      'time',
      '[data-shell-region="statusbar"]',
      '[data-status-segment]',
      'input[type="number"]',
    ]);
    expect(tabularRules[0]?.declarations).toEqual({
      'font-variant-numeric': 'tabular-nums',
    });
  });
});
