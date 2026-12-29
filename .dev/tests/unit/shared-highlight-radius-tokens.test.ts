import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('shared highlight/radius tokens', () => {
  test('omnibar radius derives from the shared input radius', () => {
    // Registry defaults reach CSS through the generated stylesheet,
    // which index.css imports before its own rules.
    expect(read('packages/client/src/index.css')).toContain(
      '@import "./theme-defaults.generated.css";',
    );
    const css = read('packages/client/src/theme-defaults.generated.css');
    expect(css).toContain('--omnibar-radius: var(--input-radius);');
    expect(css.match(/--omnibar-radius: [^;]+;/g)).toEqual([
      '--omnibar-radius: var(--input-radius);',
    ]);
    expect(read('packages/client/src/lib/theme-registry/part-02.ts')).toContain(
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
    for (const path of [
      'packages/client/src/components/Omnibar.tsx',
      'packages/client/src/components/CoachMarks.tsx',
      'packages/client/src/components/ConnectionBanner.tsx',
      'packages/client/src/components/ShellEditPanel.tsx',
      'packages/client/src/components/browser/NewTabPage.tsx',
    ]) {
      const source = read(path);
      expect(source.match(/rounded-(full|xl|2xl)\b/g) ?? [], path).toEqual([]);
    }
    expect(read('packages/client/src/components/Omnibar.tsx')).toContain(
      'rounded-(--omnibar-radius)',
    );
    expect(read('packages/client/src/components/Omnibar.tsx')).toContain(
      'rounded-(--popover-radius)',
    );
  });

  test('shadcn tabs use segmented radius and shared highlight marking', () => {
    const tabs = read('packages/client/src/components/ui/tabs.tsx');
    expect(tabs).toContain('rounded-(--segmented-radius)');
    expect(tabs).toContain('rounded-(--segmented-trigger-radius)');
    expect(
      tabs.match(/data-active:[\w-]+/g)?.filter((c) => c.startsWith('data-active:bg-')),
    ).toEqual([]);
  });

  test('omnibar hover paints the rounded bar via its own token', () => {
    const css = read('packages/client/src/theme-defaults.generated.css');
    expect(css).toContain(
      '--omnibar-hover-background: color-mix(in oklch, var(--highlight-color) 10%, transparent);',
    );
    expect(read('packages/client/src/components/Omnibar.tsx')).toContain(
      'hover:bg-(--omnibar-hover-background)',
    );
    // Statusbar blanket button paint skips omnibar internals, so the
    // inner global-mode button cannot paint square inside the pill.
    expect(read('packages/client/src/index.css')).toContain(
      '[data-shell-element]:not([data-shell-element="omnibar"])',
    );
  });
});
