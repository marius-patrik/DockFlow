import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THEME_VARIABLES } from '@/lib/theme-registry';
import { parseCss } from '../../scripts/css-rules';

const root = join(import.meta.dir, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const generated = parseCss(read('packages/client/src/theme-defaults.generated.css'));
const indexSheet = parseCss(read('packages/client/src/index.css'));

/**
 * Tab close button (#1828): the intended transparent disc never won
 * the cascade — generic density sizing, --button-radius and the
 * --min-target-size floor outranked `.dv-tab button`, painting an
 * oversized rounded rectangle. The contract: DockviewTab marks the
 * button data-tab-close-button with size="none" shape="pill", its
 * slot and box share --tab-close-size, radius is --tab-close-radius,
 * and a background paints only on hover/focus-visible/active.
 */
describe('tab close button', () => {
  test('close tokens are registered, adjustable and generated', () => {
    const byName = new Map(THEME_VARIABLES.map((variable) => [variable.name, variable]));
    const defaults: Record<string, string> = {
      '--tab-close-size': 'calc(0.875rem + 2 * var(--density-tab-close-pad))',
      '--tab-close-radius': 'var(--radius-full)',
      '--tab-close-hover-background':
        'color-mix(in oklch, var(--highlight-color) 10%, transparent)',
      '--tab-close-pressed-background':
        'color-mix(in oklch, var(--highlight-color) 24%, transparent)',
    };
    for (const [name, value] of Object.entries(defaults)) {
      expect(byName.get(name)?.group, name).toBe('Tabs');
      expect(byName.get(name)?.dark, name).toBe(value);
      expect(byName.get(name)?.light, name).toBe(value);
      expect(generated.customProperties.get(name), name).toBe(value);
    }
  });

  test('canonical tab component marks the button and shares the size token with its slot', () => {
    // Parsed lines, exact positive contract: the slot sizes from
    // --tab-close-size and the button's only size/shape props are
    // none/pill (the generic icon-xs sizing never claims it).
    const lines = read('packages/client/src/components/DockviewTab.tsx')
      .split('\n')
      .map((line) => line.trim());
    const contract = lines.filter(
      (line) =>
        line.includes('size-(--') ||
        line.startsWith('size=') ||
        line.startsWith('shape=') ||
        line === 'data-tab-close-button',
    );
    expect(contract).toEqual([
      '<span className="relative flex size-(--tab-close-size) shrink-0 items-center justify-center">',
      'size="none"',
      'shape="pill"',
      'data-tab-close-button',
    ]);
  });

  test('geometry comes from the tokens and beats the generic button rules', () => {
    const selector = '.dv-tab button[data-tab-close-button]';
    expect(indexSheet.declaration(selector, 'width')).toBe('var(--tab-close-size)');
    expect(indexSheet.declaration(selector, 'height')).toBe('var(--tab-close-size)');
    // min-* against the --min-target-size floor, which would otherwise
    // force the box back to 24px inside its slot.
    expect(indexSheet.declaration(selector, 'min-width')).toBe('var(--tab-close-size)');
    expect(indexSheet.declaration(selector, 'min-height')).toBe('var(--tab-close-size)');
    expect(indexSheet.declaration(selector, 'border-radius')).toBe('var(--tab-close-radius)');
    expect(indexSheet.declaration(selector, 'background')).toBe('transparent');
    // border:none must sit on this (0,2,1) selector: on the old
    // `.dv-tab button` it lost border-style to the generic
    // [data-slot="button"] rule, painting a permanent 3px
    // currentColor rectangular ring at rest.
    expect(indexSheet.declaration(selector, 'border')).toBe('none');
  });

  test('highlight paints only on hover, focus-visible and active', () => {
    expect(
      indexSheet.declaration('.dv-tab button[data-tab-close-button]:hover', 'background-color'),
    ).toBe('var(--tab-close-hover-background)');
    expect(
      indexSheet.declaration(
        '.dv-tab button[data-tab-close-button]:focus-visible',
        'background-color',
      ),
    ).toBe('var(--tab-close-hover-background)');
    expect(
      indexSheet.declaration('.dv-tab button[data-tab-close-button]:active', 'background-color'),
    ).toBe('var(--tab-close-pressed-background)');
    // No other rule paints a background on the close button: every
    // background/background-color declaration whose selector targets
    // it is the transparent rest state or one of the three states.
    const painters = indexSheet.rules.filter(
      (rule) =>
        rule.selectors.some((selector) => selector.includes('[data-tab-close-button]')) &&
        (rule.declarations.background !== undefined ||
          rule.declarations['background-color'] !== undefined),
    );
    expect(painters.map((rule) => rule.selector).sort()).toEqual([
      '.dv-tab button[data-tab-close-button]',
      '.dv-tab button[data-tab-close-button]:active',
      '.dv-tab button[data-tab-close-button]:focus-visible',
      '.dv-tab button[data-tab-close-button]:hover',
    ]);
  });
});
