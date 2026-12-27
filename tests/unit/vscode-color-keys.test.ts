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

  test('batch 2 keys map to dedicated vars with exact Dark Modern values', () => {
    const batch2: Record<string, [string, string]> = {
      'scrollbarSlider.hoverBackground': ['--scrollbar-thumb-hover', '#646464b3'],
      'scrollbarSlider.activeBackground': ['--scrollbar-thumb-active', '#bfbfbf66'],
      'editorGroupHeader.tabsBackground': ['--editor-group-header-tabs-background', '#181818'],
      'editorGroupHeader.tabsBorder': ['--editor-group-header-tabs-border', '#2b2b2b'],
      'panelTitle.activeForeground': ['--panel-title-active-foreground', '#cccccc'],
      'panelTitle.inactiveForeground': ['--panel-title-inactive-foreground', '#9d9d9d'],
      'panelTitle.activeBorder': ['--panel-title-active-border', '#0078d4'],
      'sideBarSectionHeader.background': ['--sidebar-section-header-background', '#181818'],
      'sideBarSectionHeader.foreground': ['--sidebar-section-header-foreground', '#cccccc'],
      'sideBarSectionHeader.border': ['--sidebar-section-header-border', '#2b2b2b'],
      'list.activeSelectionBackground': ['--list-active-selection-background', '#04395e'],
      'list.activeSelectionForeground': ['--list-active-selection-foreground', '#ffffff'],
      'list.inactiveSelectionBackground': ['--list-inactive-selection-background', '#37373d'],
      'list.focusBackground': ['--list-focus-background', '#04395e'],
      'input.background': ['--input-background', '#313131'],
      'input.placeholderForeground': ['--input-placeholder-foreground', '#989898'],
      'selection.background': ['--selection-background', '#264f78'],
      errorForeground: ['--error-foreground', '#f85149'],
    };
    for (const [key, [varName, hex]] of Object.entries(batch2)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: { 'list.activeSelectionBackground': '#123456', 'input.background': '#abcdef' },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--list-active-selection-background']).toBe('#123456');
    expect(vars['--input-background']).toBe('#abcdef');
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
