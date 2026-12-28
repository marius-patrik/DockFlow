import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_VARIABLES } from '@/lib/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
type ProfileColorDoc = {
  settings: { 'appearance.themeVars': Record<'dark' | 'light', Record<string, string>> };
};
const yamlDoc = (path: string) => parseYaml<ProfileColorDoc>(read(path));

const STOCK: Record<string, string> = {
  '--input-padding-y': '0.25rem',
  '--textarea-padding-x': 'var(--input-padding-x)',
  '--textarea-padding-y': '0.5rem',
  '--select-padding-x': 'var(--input-padding-x)',
  '--select-padding-y': '0.5rem',
  '--form-field-gap': '0.5rem',
  '--form-group-gap': '1.25rem',
  '--form-set-gap': '1rem',
  '--form-content-gap': '0.125rem',
};

describe('form control padding/gap vars (STYLING-ENGINE §C)', () => {
  test('vars registered in Controls with stock defaults in index.css', () => {
    const css = read('src/index.css');
    for (const [name, value] of Object.entries(STOCK)) {
      const variable = THEME_VARIABLES.find((entry) => entry.name === name);
      expect(variable?.group).toBe('Controls');
      expect(variable?.dark).toBe(value);
      expect(variable?.light).toBe(value);
      expect(css).toContain(`${name}: ${value};`);
      expect(css).toContain(`var(${name})`);
    }
  });

  test('consumed by the shared form primitives via data-slot rules', () => {
    const css = read('src/index.css');
    expect(css).toContain('[data-slot="input"] {\n  height: var(--input-height);');
    expect(css).toContain('padding-block: var(--input-padding-y);');
    expect(css).toContain('[data-slot="textarea"] {\n  padding-inline: var(--textarea-padding-x);');
    expect(css).toContain('padding-inline-start: var(--select-padding-x);');
    // Stock chevron inset: pr-2 is 0.125rem tighter than pl-2.5.
    expect(css).toContain(
      'padding-inline-end: max(0px, calc(var(--select-padding-x) - 0.125rem));',
    );
    expect(css).toContain('[data-slot="field"] {\n  gap: var(--form-field-gap);');
    expect(css).toContain('[data-slot="field-group"] {\n  gap: var(--form-group-gap);');
    // Nested groups and fieldsets keep the tighter stock gap-4.
    expect(css).toContain(
      '[data-slot="field-group"] > [data-slot="field-group"] {\n  gap: var(--form-set-gap);',
    );
    expect(css).toContain('gap: calc(var(--form-set-gap) * 0.75);');
    expect(css).toContain('[data-slot="field-content"] {\n  gap: var(--form-content-gap);');
  });

  test('explicit input insets and wrapping tabs beat density rules', () => {
    const css = read('src/index.css');
    // Search-icon fields (Explorer pl-7): unlayered density padding
    // must not override the explicit inset utility.
    expect(css).toContain('[data-slot="input"][class~="pl-7"]');
    expect(css).toContain('[data-slot="input"][class~="pr-20"]');
    // Repository panel tabs wrap instead of overlapping.
    expect(css).toContain('[data-slot="tabs-list"].flex-wrap');
    const repo = read('src/components/github/repo-detail/part-01.tsx');
    expect(repo).toContain('flex-wrap justify-start gap-1');
    expect(repo).toContain('[&_[data-slot=tabs-trigger]]:flex-none');
  });

  test('VS Code ships tighter form geometry as data in both modes', () => {
    const color = yamlDoc('.data/resourcepacks/vscode/profiles/color.yaml');
    for (const mode of ['dark', 'light'] as const) {
      const vars = color.settings['appearance.themeVars'][mode];
      expect(vars['--input-padding-x']).toBe('0.375rem');
      expect(vars['--input-padding-y']).toBe('0.125rem');
      expect(vars['--form-field-gap']).toBe('0.375rem');
      expect(vars['--form-group-gap']).toBe('0.75rem');
      // Textarea/select padding chains from input, so no pin needed.
      expect(vars['--textarea-padding-x']).toBeUndefined();
      expect(vars['--select-padding-x']).toBeUndefined();
    }
  });
});
