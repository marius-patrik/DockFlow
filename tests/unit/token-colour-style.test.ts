import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';

type ProfileColorDoc = {
  settings: { 'appearance.themeVars': Record<'dark' | 'light', Record<string, string>> };
};

import { THEME_VARIABLES } from '@/lib/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

// name -> [chain default, VS Code dark, VS Code light]
const VARS: Record<string, [string, string, string]> = {
  'editor-constant': ['editor-number', '#4fc1ff', '#0070c1'],
  'editor-property': ['editor-variable', '#9cdcfe', '#001080'],
  'editor-parameter': ['editor-variable', '#9cdcfe', '#001080'],
  'editor-namespace': ['editor-type', '#4ec9b0', '#267f99'],
  'editor-enum': ['editor-type', '#4ec9b0', '#267f99'],
  'editor-enum-member': ['editor-constant', '#b5cea8', '#098658'],
  'editor-type-parameter': ['editor-type', '#4ec9b0', '#267f99'],
  'editor-builtin': ['editor-type', '#4ec9b0', '#267f99'],
  'editor-decorator': ['editor-function', '#dcdcaa', '#795e26'],
  'editor-macro': ['editor-function', '#dcdcaa', '#795e26'],
  'editor-event': ['editor-property', '#9cdcfe', '#001080'],
  'editor-readonly': ['editor-constant', '#4fc1ff', '#0070c1'],
  'editor-regexp': ['editor-tag', '#d16969', '#811f3f'],
  'editor-escape': ['editor-number', '#d7ba7d', '#ee0000'],
  'editor-unit': ['editor-number', '#b5cea8', '#098658'],
  'editor-invalid': ['destructive', '#f44747', '#cd3131'],
  'editor-heading': ['editor-keyword', '#569cd6', '#800000'],
  'editor-link': ['editor-string', '#ce9178', '#a31515'],
  'editor-punctuation': ['editor-operator', '#d4d4d4', '#000000'],
  'editor-label': ['editor-attribute', '#c8c8c8', '#000000'],
  'editor-selector': ['editor-attribute', '#d7ba7d', '#800000'],
  'editor-modifier': ['editor-keyword', '#569cd6', '#0000ff'],
};

describe('token-colour vars (STYLING-ENGINE §T)', () => {
  test('registered in Editor group with chain defaults (stock unchanged)', () => {
    for (const [name, [chain]] of Object.entries(VARS)) {
      const variable = THEME_VARIABLES.find((entry) => entry.name === `--${name}`);
      expect(variable?.group).toBe('Editor');
      expect(variable?.dark).toBe(`var(--${chain})`);
      expect(variable?.light).toBe(`var(--${chain})`);
    }
  });

  test('index.css defines every var in both mode blocks', () => {
    const css = read('src/index.css');
    for (const [name, [chain]] of Object.entries(VARS)) {
      const occurrences = css.split(`--${name}: var(--${chain});`).length - 1;
      expect(occurrences).toBe(2);
    }
  });

  test('every var is consumed by a Monaco token rule; own keys not borrowed', () => {
    const rules = read('src/lib/build-monaco-token-rules.ts');
    for (const name of Object.keys(VARS)) {
      expect(rules).toContain(`token('--${name}'`);
    }
    // Keys that used to borrow a sibling var now use their own.
    expect(rules).toContain("'regexp', foreground: token('--editor-regexp'");
    expect(rules).toContain("'string.escape', foreground: token('--editor-escape'");
    expect(rules).toContain("'invalid', foreground: token('--editor-invalid'");
    expect(rules).toContain("'constant', foreground: token('--editor-constant'");
    expect(rules).toContain("'annotation', foreground: token('--editor-decorator'");
    expect(rules).not.toContain("token('--destructive'");
  });

  test('VS Code profile ships Dark/Light Modern hex as data, both modes', () => {
    const profile = parseYaml<ProfileColorDoc>(
      read('.data/resourcepacks/vscode/profiles/color.yaml'),
    );
    const vars = profile.settings['appearance.themeVars'];
    for (const [name, [, dark, light]] of Object.entries(VARS)) {
      expect(vars.dark[`--${name}`]).toBe(dark);
      expect(vars.light[`--${name}`]).toBe(light);
    }
  });

  test('no profile-identity branch in the token rules', () => {
    const rules = read('src/lib/build-monaco-token-rules.ts');
    expect(rules).not.toMatch(/profile\s*===|profileId\s*===/);
  });
});
