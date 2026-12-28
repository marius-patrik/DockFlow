import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_VARIABLES } from '@/lib/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
type ProfileColorDoc = {
  settings: { 'appearance.themeVars': Record<'dark' | 'light', Record<string, string>> };
};
const yamlDoc = (path: string) => parseYaml<ProfileColorDoc>(read(path));

const VARS = [
  ['--tab-preview-font-style', 'italic'],
  ['--tab-preview-font-weight', 'inherit'],
  ['--tab-preview-foreground', 'inherit'],
  ['--tab-preview-opacity', '1'],
] as const;

describe('preview tab label vars (STYLING-ENGINE §O)', () => {
  test('registered in Tabs with stock defaults in index.css, consumed via var()', () => {
    const css = read('src/index.css');
    for (const [name, stock] of VARS) {
      const variable = THEME_VARIABLES.find((entry) => entry.name === name);
      expect(variable?.group).toBe('Tabs');
      expect(variable?.dark).toBe(stock);
      expect(variable?.light).toBe(stock);
      expect(css).toContain(`${name}: ${stock};`);
      expect(css).toContain(`var(${name})`);
    }
    expect(css).toContain('[data-preview-tab] .dockflow-tab-label');
  });

  test('DockviewTab has no hard-coded italic; preview hook + label class remain', () => {
    const tab = read('src/components/DockviewTab.tsx');
    expect(tab).not.toContain("' italic'");
    expect(tab).toContain('data-preview-tab={preview || undefined}');
    expect(tab).toContain('dockflow-tab-label');
  });

  test('VS Code profile ships italic preview tabs as data in both modes', () => {
    const color = yamlDoc('.data/resourcepacks/vscode/profiles/color.yaml');
    const themeVars = color.settings['appearance.themeVars'] as Record<
      string,
      Record<string, string>
    >;
    expect(Object.keys(themeVars).sort()).toEqual(['dark', 'light']);
    for (const vars of Object.values(themeVars)) {
      expect(vars['--tab-preview-font-style']).toBe('italic');
    }
  });
});
