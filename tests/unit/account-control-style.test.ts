import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_VARIABLES } from '@/lib/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const yamlDoc = (path: string) => parseYaml(read(path));

const VARS: Record<string, string> = {
  '--account-control-height': '3rem',
  '--account-control-gap': '0.5rem',
  '--account-avatar-size': '2rem',
  '--account-avatar-radius': 'var(--radius-lg)',
  '--account-avatar-font-size': '0.75rem',
  '--account-name-font-size': '0.875rem',
  '--account-detail-font-size': '0.75rem',
  '--account-chevron-size': '1rem',
  '--account-bar-avatar-size': '1.5rem',
  '--account-bar-avatar-radius': 'var(--radius-md)',
  '--account-bar-avatar-font-size': '0.625rem',
};

describe('account control size vars (STYLING-ENGINE §M)', () => {
  test('registered in Shell with stock defaults in index.css', () => {
    const css = read('src/index.css');
    for (const [name, value] of Object.entries(VARS)) {
      const variable = THEME_VARIABLES.find((entry) => entry.name === name);
      expect(variable?.group).toBe('Shell');
      expect(variable?.dark).toBe(value);
      expect(variable?.light).toBe(value);
      expect(css).toContain(`${name}: ${value};`);
    }
  });

  test('AuthControls consumes every var; no hard-coded account geometry left', () => {
    const auth = read('src/components/AuthControls.tsx');
    for (const name of Object.keys(VARS)) {
      if (name === '--account-control-height' || name === '--account-control-gap') continue;
      expect(auth).toContain(name);
    }
    expect(auth).not.toContain('size-8 rounded-lg');
    expect(auth).not.toContain('size-6 rounded-');
    expect(auth).not.toContain('text-[10px]');
    expect(auth).toContain('data-account-variant="sidebar"');
    const css = read('src/index.css');
    expect(css).toContain('[data-account-variant="sidebar"]');
    expect(css).toContain('height: var(--account-control-height);');
    expect(css).toContain('gap: var(--account-control-gap);');
    // Activity placement stays circular; collapsed rail geometry wins.
    expect(css).toContain('[data-account-variant="activity"] [data-slot="avatar"]');
    expect(css).toContain(
      '[data-collapsible="icon"] [data-shell-element="account-menu"] [data-slot="avatar"]',
    );
  });

  test('profiles ship avatar shape/size as data in both modes, no branches', () => {
    for (const profile of ['macos', 'chatgpt'] as const) {
      const color = yamlDoc(`profiles/${profile}/color.yaml`);
      for (const mode of ['dark', 'light'] as const) {
        expect(color.settings['appearance.themeVars'][mode]['--account-avatar-radius']).toBe(
          '999px',
        );
      }
    }
    const vscode = yamlDoc('profiles/vscode/color.yaml');
    for (const mode of ['dark', 'light'] as const) {
      const vars = vscode.settings['appearance.themeVars'][mode];
      expect(vars['--account-control-height']).toBe('2.5rem');
      expect(vars['--account-avatar-size']).toBe('1.5rem');
      expect(vars['--account-avatar-radius']).toBe('999px');
    }
    const auth = read('src/components/AuthControls.tsx');
    expect(auth).not.toMatch(/profile\s*===/);
  });
});
const json = (path: string) => JSON.parse(read(path));
      const color = json(`.data/resourcepacks/${profile}/themes/${profile}.json`);
    const vscode = json('.data/resourcepacks/vscode/themes/vscode.json');
