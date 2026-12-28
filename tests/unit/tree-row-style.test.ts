import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';

type ProfileColorDoc = {
  settings: { 'appearance.themeVars': Record<'dark' | 'light', Record<string, string>> };
};

import { THEME_VARIABLES } from '@/lib/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

const VARS: Record<string, string> = {
  '--tree-row-height': 'var(--density-row-height)',
  '--tree-row-height-compact': 'calc(var(--density-row-height) * 0.75)',
  '--tree-row-font-size': '0.875rem',
  '--tree-row-font-size-compact': '0.8125rem',
  '--tree-row-radius': '0.375rem',
  '--tree-row-gap': '0.375rem',
  '--tree-row-padding-x': '0.5rem',
  '--tree-guide-color': 'var(--sidebar-border)',
  '--tree-guide-width': 'var(--border-width)',
  '--tree-guide-offset': '8px',
};

describe('tree row style vars', () => {
  test('registered in Shell group with stock defaults in CSS', () => {
    const css = read('src/index.css');
    for (const [name, value] of Object.entries(VARS)) {
      const variable = THEME_VARIABLES.find((entry) => entry.name === name);
      expect(variable?.group).toBe('Shell');
      expect(variable?.dark).toBe(value);
      expect(css).toContain(`${name}: ${value};`);
    }
  });

  test('consumed by the data-tree-row rule, compact variant included', () => {
    const css = read('src/index.css');
    expect(css).toContain('[data-tree-row] {');
    expect(css).toContain('height: var(--tree-row-height);');
    expect(css).toContain('font-size: var(--tree-row-font-size);');
    expect(css).toContain('border-radius: var(--tree-row-radius);');
    expect(css).toContain('gap: var(--tree-row-gap);');
    expect(css).toContain('padding-right: var(--tree-row-padding-x);');
    expect(css).toContain('[data-tree-row][data-compact] {');
    expect(css).toContain('height: var(--tree-row-height-compact);');
    expect(css).toContain('font-size: var(--tree-row-font-size-compact);');
  });

  test('FileTree rows carry the hook and guides read the vars', () => {
    const tree =
      read('src/components/FileTree.tsx') +
      read('src/components/FileTreeNodes.tsx') +
      read('src/components/FileTreeShared.ts');
    expect(tree.match(/data-tree-row/g)?.length).toBe(2);
    expect(tree).toContain('var(--tree-guide-color)');
    expect(tree).toContain('var(--tree-guide-width)');
    expect(tree).toContain("backgroundPosition: 'var(--tree-guide-offset) 0'");
    // Both file and folder rows paint guides through the shared helper.
    expect(tree.match(/treeGuideStyle\(depth/g)?.length).toBe(2);
    // No hard-coded row geometry classes remain.
    expect(tree).not.toContain("compact ? 'py-0.5 text-[13px]' : 'py-1.5 text-sm'");
    expect(tree).not.toMatch(/profile\s*===/);
  });

  test('VS Code ships 22px square rows + guide stroke in both modes', () => {
    const color = parseYaml<ProfileColorDoc>(
      read('.data/resourcepacks/vscode/profiles/color.yaml'),
    );
    const themeVars = color.settings['appearance.themeVars'] as Record<
      string,
      Record<string, string>
    >;
    const dark = themeVars.dark;
    const light = themeVars.light;
    for (const mode of [dark, light]) {
      expect(mode?.['--tree-row-height']).toBe('22px');
      expect(mode?.['--tree-row-height-compact']).toBe('22px');
      expect(mode?.['--tree-row-font-size']).toBe('13px');
      expect(mode?.['--tree-row-radius']).toBe('0px');
    }
    expect(dark?.['--tree-guide-color']).toBe('#585858');
    expect(light?.['--tree-guide-color']).toBe('#a9a9a9');
  });
});
