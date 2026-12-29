import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { THEME_VARIABLES } from '@/lib/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('separator centering', () => {
  test('generic separator centres on the cross axis at full length by default', () => {
    const source = read('packages/client/src/components/ui/separator.tsx');
    expect(source).toContain('self-center');
    expect(source).toContain('data-vertical:h-full');
    expect(source).toContain('data-horizontal:w-full');
  });

  test('bar separators derive length from the configurable inset token', () => {
    const inset = THEME_VARIABLES.find((variable) => variable.name === '--separator-inset');
    expect(inset?.dark).toBe('var(--shell-spacing)');
    expect(inset?.light).toBe('var(--shell-spacing)');
    for (const path of [
      'packages/client/src/components/shell-elements/part-02.tsx',
      'packages/client/src/components/GlobalToolbar.tsx',
    ]) {
      expect(read(path)).toContain(
        'h-[calc(var(--chrome-element-height)-2*var(--separator-inset))]',
      );
    }
  });

  test('menu separators centre between rows with equal token margins', () => {
    const css = read('packages/client/src/index.css');
    expect(css).toContain('[data-slot="command-separator"]');
    expect(css).toContain('margin-block: var(--menu-separator-spacing)');
    expect(css).toContain('margin-inline: calc(-1 * var(--menu-padding))');
  });
});
