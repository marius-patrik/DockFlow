import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { buttonVariants } from '../../../packages/client/src/components/ui/button';
import { THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { parseCss } from '../../scripts/css-rules';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('tree/list row density and alignment', () => {
  test('row variant is left-aligned full-width with no button-card chrome size', () => {
    const classes = buttonVariants({ variant: 'row', size: 'none' });
    expect(classes).toContain('justify-start');
    expect(classes).toContain('w-full');
    expect(classes).toContain('text-start');
  });

  test('tree geometry stays configurable via theme tokens and density', () => {
    const sheet = parseCss(read('packages/client/src/index.css'));
    expect(sheet.declaration('[data-tree-row]', 'height')).toBe('var(--tree-row-height)');
    expect(sheet.declaration('[data-tree-row]', 'justify-content')).toBe('flex-start');
    const variable = THEME_VARIABLES.find((candidate) => candidate.name === '--tree-row-height');
    expect(variable?.label).toBe('Tree row height');
    expect(variable?.dark).toBe('var(--density-row-height)');
  });
});
