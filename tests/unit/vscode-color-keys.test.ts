import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { vscodeThemeProfile } from '@/lib/theme-stack';
import { VSCODE_COLOR_MAP } from '@/lib/vscode-color-map';
import vscodeColor from '../../profiles/vscode/color.json';

const darkVars = (
  vscodeColor.settings['appearance.themeVars'] as {
    dark: Record<string, string>;
  }
).dark;

describe('VSCODE_COLOR_MAP (§29 colour keys)', () => {
  test('covers at least 100 VS Code colour keys', () => {
    expect(Object.keys(VSCODE_COLOR_MAP).length).toBeGreaterThanOrEqual(100);
  });

  test('every mapped var is a real theme var in index.css', () => {
    const css = readFileSync(join(import.meta.dir, '../../src/index.css'), 'utf8');
    for (const varName of new Set(Object.values(VSCODE_COLOR_MAP))) {
      expect(css).toContain(`${varName}:`);
    }
  });

  test('VS Code profile colour layer sets every mapped var (Dark Modern)', () => {
    for (const [key, varName] of Object.entries(VSCODE_COLOR_MAP)) {
      expect(darkVars[varName], `${key} -> ${varName}`).toBeDefined();
    }
  });

  test('spot-check exact Dark Modern values', () => {
    expect(darkVars[VSCODE_COLOR_MAP['activityBar.background']]).toBe('#181818');
    expect(darkVars[VSCODE_COLOR_MAP['editor.background']]).toBe('#1f1f1f');
    expect(darkVars[VSCODE_COLOR_MAP['terminal.ansiRed']]).toBe('#cd3131');
    expect(darkVars[VSCODE_COLOR_MAP['statusBar.background']]).toBe('#181818');
    expect(darkVars[VSCODE_COLOR_MAP['tab.activeBackground']]).toBe('#1f1f1f');
  });

  test('theme import converts new keys and ignores junk', () => {
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: {
        'activityBar.foreground': '#ffffff',
        'terminal.ansiGreen': '#0dbc79',
        'diffEditor.insertedTextBackground': '#9bb95533',
        'gitDecoration.modifiedResourceForeground': '#e2c08d',
        'unknown.key': '#123456',
        'editor.background': 42,
      },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--activitybar-foreground']).toBe('#ffffff');
    expect(vars['--terminal-green']).toBe('#0dbc79');
    expect(vars['--diff-code-insert-background-color']).toBe('#9bb95533');
    expect(vars['--warning']).toBe('#e2c08d');
    expect(vars['--editor-background']).toBeUndefined();
  });
});
