import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { THEME_VARIABLES } from '@/lib/theme-registry';
import { parseCss } from '../../scripts/css-rules';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('separator centering', () => {
  test('generic separator centres on the cross axis at full length by default', () => {
    const classes =
      read('packages/client/src/components/ui/separator.tsx').match(/[\w\-()[\]:,%./=]+/g) ?? [];
    const centering = classes.filter((token) =>
      ['self-center', 'data-vertical:h-full', 'data-horizontal:w-full'].includes(token),
    );
    expect([...new Set(centering)].sort()).toEqual([
      'data-horizontal:w-full',
      'data-vertical:h-full',
      'self-center',
    ]);
  });

  test('bar separators derive length from the configurable inset token', () => {
    const inset = THEME_VARIABLES.find((variable) => variable.name === '--separator-inset');
    expect(inset?.dark).toBe('var(--shell-spacing)');
    expect(inset?.light).toBe('var(--shell-spacing)');
  });

  test('menu separators centre between rows with equal token margins', () => {
    const sheet = parseCss(read('packages/client/src/index.css'));
    expect(sheet.declarationWhere('[data-slot="command-separator"]', 'margin-block')).toBe(
      'var(--menu-separator-spacing)',
    );
    expect(sheet.declarationWhere('[data-slot="command-separator"]', 'margin-inline')).toBe(
      'calc(-1 * var(--menu-padding))',
    );
  });
});
