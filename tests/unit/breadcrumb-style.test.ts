import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_VARIABLES } from '@/lib/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const yamlDoc = (path: string) => parseYaml(read(path));

const VARS: Record<string, string> = {
  '--breadcrumb-height': '20px',
  '--breadcrumb-padding-x': '8px',
  '--breadcrumb-gap': '2px',
  '--breadcrumb-font': 'inherit',
  '--breadcrumb-font-size': '12px',
  '--breadcrumb-font-weight': '400',
  '--breadcrumb-foreground': 'var(--muted-foreground)',
  '--breadcrumb-active-foreground': 'var(--foreground)',
  '--breadcrumb-separator-color': 'var(--breadcrumb-foreground)',
  '--breadcrumb-separator-size': '12px',
  '--breadcrumb-hover-background': 'var(--accent)',
  '--breadcrumb-hover-foreground': 'var(--accent-foreground)',
  '--breadcrumb-item-padding-x': '4px',
  '--breadcrumb-item-radius': 'var(--radius-sm)',
};

describe('breadcrumb vars (STYLING-ENGINE §T)', () => {
  test('registered in Editor group with stock defaults in index.css', () => {
    const css = read('src/index.css');
    for (const [name, value] of Object.entries(VARS)) {
      const variable = THEME_VARIABLES.find((entry) => entry.name === name);
      expect(variable?.group).toBe('Editor');
      expect(variable?.dark).toBe(value);
      expect(variable?.light).toBe(value);
      expect(css).toContain(`${name}: ${value};`);
    }
  });

  test('every var is consumed by the breadcrumb rules', () => {
    const css = read('src/index.css');
    const start = css.indexOf('[data-editor-breadcrumbs] {');
    expect(start).toBeGreaterThan(-1);
    const rules = css.slice(
      start,
      css.indexOf('\n}\n', css.indexOf('[data-breadcrumb-separator]')),
    );
    for (const name of Object.keys(VARS)) {
      expect(rules).toContain(`var(${name})`);
    }
    expect(rules).toContain('button[data-breadcrumb-item]:hover');
    expect(rules).toContain('[aria-current="page"]');
  });

  test('component carries no hard-coded size/colour classes', () => {
    const component = read('src/components/EditorBreadcrumbs.tsx');
    expect(component).toContain('data-editor-breadcrumbs');
    expect(component).toContain('size-(--breadcrumb-separator-size)');
    for (const hard of [
      'px-2',
      'py-0.5',
      'text-xs',
      'text-muted-foreground',
      'gap-0.5',
      'rounded-sm',
      'hover:bg-accent',
      'size-3',
    ]) {
      expect(component).not.toContain(hard);
    }
    // Behaviour unchanged: folders open Explorer, file is current.
    expect(component).toContain("openPanel('files')");
    expect(component).toContain('aria-current="page"');
  });

  test('VS Code values are profile data in both modes, no branch', () => {
    const colour = yamlDoc('profiles/vscode/color.yaml');
    for (const mode of ['dark', 'light'] as const) {
      const vars = colour.settings['appearance.themeVars'][mode];
      expect(vars['--breadcrumb-height']).toBe('22px');
      expect(vars['--breadcrumb-font-size']).toBe('13px');
      expect(vars['--breadcrumb-hover-background']).toBe('transparent');
    }
    expect(colour.settings['appearance.themeVars'].dark['--breadcrumb-foreground']).toBe('#a9a9a9');
    expect(colour.settings['appearance.themeVars'].light['--breadcrumb-foreground']).toBe(
      '#616161',
    );
    expect(read('src/components/EditorBreadcrumbs.tsx')).not.toMatch(/profile\s*===/);
  });
});
const json = (path: string) => JSON.parse(read(path));
    expect(rules).toContain("[aria-current='page']");
    const colour = json('.data/resourcepacks/vscode/themes/vscode.json');
