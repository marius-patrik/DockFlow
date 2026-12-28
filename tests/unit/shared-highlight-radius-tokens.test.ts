import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('shared highlight/radius tokens', () => {
  test('omnibar radius derives from the shared input radius', () => {
    // Registry defaults reach CSS through the generated stylesheet,
    // which index.css imports before its own rules.
    expect(read('src/index.css')).toContain('@import "./theme-defaults.generated.css";');
    const css = read('src/theme-defaults.generated.css');
    expect(css).toContain('--omnibar-radius: var(--input-radius);');
    expect(css).not.toContain('--omnibar-radius: 999px');
    expect(read('src/lib/theme-registry/part-02.ts')).toContain(
      "'omnibar-radius', 'Omnibar radius', 'var(--input-radius)'",
    );
  });

  test('active pill tab derives from highlight tokens, no tab-only solid', () => {
    const css = read('src/theme-defaults.generated.css');
    expect(css).toContain('--tab-pill-active-background: var(--highlight-color);');
    expect(css).toContain('--tab-pill-active-foreground: var(--highlight-solid-foreground);');
    expect(css).toContain('--tab-pill-active-border: var(--highlight-color);');
    expect(css).not.toContain('Pill shape owns its active fill');
  });

  test('shell surfaces use radius tokens, not fixed rounded utilities', () => {
    for (const path of [
      'src/components/Omnibar.tsx',
      'src/components/CoachMarks.tsx',
      'src/components/ConnectionBanner.tsx',
      'src/components/ShellEditPanel.tsx',
      'src/components/browser/NewTabPage.tsx',
    ]) {
      const source = read(path);
      expect(source, path).not.toMatch(/rounded-(full|xl|2xl)\b/);
    }
    expect(read('src/components/Omnibar.tsx')).toContain('rounded-(--omnibar-radius)');
    expect(read('src/components/Omnibar.tsx')).toContain('rounded-(--popover-radius)');
  });

  test('shadcn tabs use segmented radius and shared highlight marking', () => {
    const tabs = read('src/components/ui/tabs.tsx');
    expect(tabs).toContain('rounded-(--segmented-radius)');
    expect(tabs).toContain('rounded-(--segmented-trigger-radius)');
    expect(tabs).not.toContain('data-active:bg-');
  });
});
