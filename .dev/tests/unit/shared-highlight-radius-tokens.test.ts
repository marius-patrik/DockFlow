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
 * Shared highlight/radius tokens (PLAN row 2 rules audit): token
 * values are asserted on the theme registry and on the parsed
 * generated CSS, and surface usage is a general scanner over shell
 * components — no source-snippet pins.
 */
describe('shared highlight/radius tokens', () => {
  test('omnibar, pill tab and hover tokens derive from the shared tokens', () => {
    const byName = new Map(THEME_VARIABLES.map((variable) => [variable.name, variable]));
    const derived: Record<string, string> = {
      '--omnibar-radius': 'var(--input-radius)',
      '--tab-pill-active-background': 'var(--highlight-fill)',
      '--tab-pill-active-foreground': 'var(--highlight-foreground)',
      '--tab-pill-active-border': 'transparent',
      '--omnibar-hover-background': 'color-mix(in oklch, var(--highlight-color) 10%, transparent)',
    };
    for (const [name, value] of Object.entries(derived)) {
      expect(byName.get(name)?.dark, name).toBe(value);
      expect(byName.get(name)?.light, name).toBe(value);
      // Registry defaults reach CSS through the generated stylesheet,
      // which index.css imports before its own rules.
      expect(generated.customProperties.get(name), name).toBe(value);
    }
    expect(indexSheet.imports).toContain('./theme-defaults.generated.css');
    expect(generated.customPropertyValues('--omnibar-radius')).toEqual(['var(--input-radius)']);
    expect(byName.get('--omnibar-radius')?.label).toBe('Omnibar radius');
    // Statusbar blanket button paint skips omnibar internals, so the
    // inner global-mode button cannot paint square inside the pill.
    expect(indexSheet.hasSelector('[data-shell-element]:not([data-shell-element="omnibar"])')).toBe(
      true,
    );
    const css = read('packages/client/src/theme-defaults.generated.css');
    expect(css).toContain('--omnibar-radius: var(--input-radius);');
    expect(css.match(/--omnibar-radius: [^;]+;/g)).toEqual([
      '--omnibar-radius: var(--input-radius);',
    ]);
    expect(read('packages/lib/src/theme-registry/part-02.ts')).toContain(
      "'omnibar-radius', 'Omnibar radius', 'var(--input-radius)'",
    );
  });

  test('active pill tab derives from the one highlight token', () => {
    const css = read('packages/client/src/theme-defaults.generated.css');
    expect(css).toContain('--tab-pill-active-background: var(--highlight-fill);');
    expect(css).toContain('--tab-pill-active-foreground: var(--highlight-foreground);');
    expect(css).toContain('--tab-pill-active-border: transparent;');
  });

  test('shell surfaces use radius tokens, not fixed rounded utilities', () => {
    const offenders = [
      'packages/client/src/components/Omnibar.tsx',
      'packages/client/src/components/CoachMarks.tsx',
      'packages/client/src/components/ConnectionBanner.tsx',
      'plugins/layout/components/ShellEditPanel.tsx',
      'packages/client/src/components/browser/NewTabPage.tsx',
    ].flatMap((path) =>
      [...read(path).matchAll(/rounded-(?:full|xl|2xl)\b/g)].map((match) => `${path}: ${match[0]}`),
    );
    expect(offenders).toEqual([]);
  });

  test('omnibar and tabs paint through their radius/highlight tokens', () => {
    const tokensOf = (path: string, pattern: RegExp) =>
      [...new Set([...read(path).matchAll(pattern)].map((match) => match[1]))].sort();
    expect(
      tokensOf(
        'packages/client/src/components/Omnibar.tsx',
        /(?:rounded|hover:bg)-\((--[a-z-]+)\)/g,
      ),
    ).toEqual([
      '--omnibar-chip-radius',
      '--omnibar-hover-background',
      '--omnibar-radius',
      '--panel-menu-row-radius',
      '--popover-radius',
      '--radius',
    ]);
    const tabs = 'packages/client/src/components/ui/tabs.tsx';
    expect(tokensOf(tabs, /rounded-\((--[a-z-]+)\)/g)).toEqual([
      '--segmented-radius',
      '--segmented-trigger-radius',
    ]);
    // Active tab paint comes from the highlight system, never a
    // surface-specific data-active background utility.
    const activeBackgrounds = [...read(tabs).matchAll(/data-active:bg-[\w-]+/g)].map(
      (match) => match[0],
    );
    expect(activeBackgrounds).toEqual([]);
  });
});
