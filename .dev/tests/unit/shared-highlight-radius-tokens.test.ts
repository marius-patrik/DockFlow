import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { parseCss } from '../../scripts/css-rules';

const root = join(import.meta.dir, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const generated = parseCss(read('packages/client/src/theme-defaults.generated.css'));
const indexSheet = parseCss(read('packages/client/src/index.css'));

describe('shared highlight/radius tokens', () => {
  test('omnibar radius derives from the shared input radius', () => {
    // Registry defaults reach CSS through the generated stylesheet,
    // which index.css imports before its own rules.
    expect(indexSheet.imports).toContain('./theme-defaults.generated.css');
    expect(generated.customPropertyValues('--omnibar-radius')).toEqual(['var(--input-radius)']);
    const variable = THEME_VARIABLES.find((candidate) => candidate.name === '--omnibar-radius');
    expect(variable?.label).toBe('Omnibar radius');
    expect(variable?.dark).toBe('var(--input-radius)');
    expect(variable?.light).toBe('var(--input-radius)');
  });

  test('active pill tab derives from the one highlight token', () => {
    expect(generated.customProperties.get('--tab-pill-active-background')).toBe(
      'var(--highlight-fill)',
    );
    expect(generated.customProperties.get('--tab-pill-active-foreground')).toBe(
      'var(--highlight-foreground)',
    );
    expect(generated.customProperties.get('--tab-pill-active-border')).toBe('transparent');
  });

  test('shell surfaces use radius tokens, not fixed rounded utilities', () => {
    // General scanner: no shell surface may hardcode a fixed radius
    // utility where the shared token scale belongs.
    const offenders: string[] = [];
    for (const path of [
      'packages/client/src/components/Omnibar.tsx',
      'packages/client/src/components/CoachMarks.tsx',
      'packages/client/src/components/ConnectionBanner.tsx',
      'packages/client/src/components/ShellEditPanel.tsx',
      'packages/client/src/components/browser/NewTabPage.tsx',
    ]) {
      const fixed = read(path).match(/rounded-(full|xl|2xl)\b/g) ?? [];
      if (fixed.length > 0) offenders.push(`${path}: ${fixed.join(', ')}`);
    }
    expect(offenders).toEqual([]);
  });

  test('shadcn tabs use segmented radius and shared highlight marking', () => {
    const tabs = read('packages/client/src/components/ui/tabs.tsx');
    const classes = tabs.match(/rounded-\(--[\w-]+\)/g) ?? [];
    expect([...new Set(classes)].sort()).toEqual([
      'rounded-(--segmented-radius)',
      'rounded-(--segmented-trigger-radius)',
    ]);
    expect(
      tabs.match(/data-active:[\w-]+/g)?.filter((c) => c.startsWith('data-active:bg-')) ?? [],
    ).toEqual([]);
  });

  test('omnibar hover paints the rounded bar via its own token', () => {
    expect(generated.customProperties.get('--omnibar-hover-background')).toBe(
      'color-mix(in oklch, var(--highlight-color) 10%, transparent)',
    );
    // Statusbar blanket button paint skips omnibar internals, so the
    // inner global-mode button cannot paint square inside the pill.
    expect(indexSheet.hasSelector('[data-shell-element]:not([data-shell-element="omnibar"])')).toBe(
      true,
    );
  });
});
