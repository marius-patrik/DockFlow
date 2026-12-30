import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { vscodeThemeProfile } from '@/lib/theme-stack';
import { VSCODE_COLOR_MAP } from '@/lib/vscode-color-map';
import vscodeColor from '../../../.data/resourcepacks/vscode/themes/vscode.json';
import { parseCss } from '../../scripts/css-rules';

const darkVars = (
  vscodeColor.settings['appearance.themeVars'] as {
    dark: Record<string, string>;
  }
).dark;

describe('VSCODE_COLOR_MAP (§29 colour keys)', () => {
  test('batch 6 keys map to dedicated vars with exact Dark Modern values', () => {
    const batch6: Record<string, [string, string]> = {
      'statusBar.debuggingBackground': ['--statusbar-debugging-background', '#cc6633'],
      'statusBar.noFolderBackground': ['--statusbar-no-folder-background', '#68217a'],
      'debugToolBar.background': ['--debug-toolbar-background', '#333333'],
      'testing.iconPassed': ['--testing-icon-passed', '#73c991'],
      'testing.iconFailed': ['--testing-icon-failed', '#f14c4c'],
      'chart.line': ['--chart-line', '#cccccc33'],
      contrastBorder: ['--contrast-border', 'transparent'],
    };
    for (const [key, [varName, hex]] of Object.entries(batch6)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
  });

  test('batch 7 keys map to dedicated vars with exact Dark Modern values', () => {
    const batch7: Record<string, [string, string]> = {
      'debugIcon.breakpointForeground': ['--debug-icon-breakpoint', '#e51400'],
      'debugIcon.breakpointDisabledForeground': ['--debug-icon-breakpoint-disabled', '#848484'],
      'debugIcon.breakpointUnverifiedForeground': ['--debug-icon-breakpoint-unverified', '#848484'],
      'debugIcon.breakpointCurrentStackframeForeground': [
        '--debug-icon-breakpoint-current-stackframe',
        '#ffcc00',
      ],
      'debugIcon.breakpointStackframeForeground': ['--debug-icon-breakpoint-stackframe', '#89d185'],
      'debugIcon.startForeground': ['--debug-icon-start', '#89d185'],
      'debugIcon.pauseForeground': ['--debug-icon-pause', '#75beff'],
      'debugIcon.stopForeground': ['--debug-icon-stop', '#f48771'],
      'debugIcon.disconnectForeground': ['--debug-icon-disconnect', '#f48771'],
      'debugIcon.restartForeground': ['--debug-icon-restart', '#89d185'],
      'debugIcon.stepOverForeground': ['--debug-icon-step-over', '#75beff'],
      'debugIcon.stepIntoForeground': ['--debug-icon-step-into', '#75beff'],
      'debugIcon.stepOutForeground': ['--debug-icon-step-out', '#75beff'],
      'debugIcon.continueForeground': ['--debug-icon-continue', '#75beff'],
      'debugIcon.stepBackForeground': ['--debug-icon-step-back', '#75beff'],
      'testing.iconErrored': ['--testing-icon-errored', '#f88070'],
      'testing.iconQueued': ['--testing-icon-queued', '#cca700'],
      'testing.iconUnset': ['--testing-icon-unset', '#848484'],
      'testing.iconSkipped': ['--testing-icon-skipped', '#848484'],
      'testing.runAction': ['--testing-run-action', '#73c991'],
      'charts.foreground': ['--chart-foreground', '#cccccc'],
      'charts.red': ['--chart-red', '#f14c4c'],
      'charts.blue': ['--chart-blue', '#3794ff'],
      'charts.yellow': ['--chart-yellow', '#cca700'],
      'charts.orange': ['--chart-orange', '#d18616'],
      'charts.green': ['--chart-green', '#89d185'],
      'charts.purple': ['--chart-purple', '#b180d7'],
    };
    for (const [key, [varName, hex]] of Object.entries(batch7)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: { 'debugIcon.breakpointForeground': '#123456', 'charts.purple': '#abcdef' },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--debug-icon-breakpoint']).toBe('#123456');
    expect(vars['--chart-purple']).toBe('#abcdef');
  });

  test('covers the exact VS Code colour key catalogue', () => {
    expect(Object.keys(VSCODE_COLOR_MAP).length).toBe(174);
    expect(new Set(Object.values(VSCODE_COLOR_MAP)).size).toBe(167);
  });

  test('every mapped var is a real theme var with a generated CSS default', () => {
    const sheet = parseCss(
      readFileSync(join(import.meta.dir, '../../../packages/client/src/index.css'), 'utf8') +
        readFileSync(
          join(import.meta.dir, '../../../packages/client/src/theme-defaults.generated.css'),
          'utf8',
        ),
    );
    const missing = [...new Set(Object.values(VSCODE_COLOR_MAP))].filter(
      (varName) => !sheet.customProperties.has(varName),
    );
    expect(missing).toEqual([]);
  });

  test('VS Code profile colour layer sets every mapped var (Dark Modern)', () => {
    for (const [key, varName] of Object.entries(VSCODE_COLOR_MAP)) {
      expect(darkVars[varName], `${key} -> ${varName}`).toBeDefined();
    }
  });

  test('spot-check exact Dark Modern values', () => {
    expect(darkVars[VSCODE_COLOR_MAP['activityBar.background']!]!).toBe('#181818');
    expect(darkVars[VSCODE_COLOR_MAP['editor.background']!]!).toBe('#1f1f1f');
    expect(darkVars[VSCODE_COLOR_MAP['terminal.ansiRed']!]!).toBe('#cd3131');
    expect(darkVars[VSCODE_COLOR_MAP['statusBar.background']!]!).toBe('#181818');
    expect(darkVars[VSCODE_COLOR_MAP['tab.activeBackground']!]!).toBe('#1f1f1f');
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

  test('batch 3 keys map to dedicated vars with exact Dark Modern values', () => {
    const batch3: Record<string, [string, string]> = {
      'list.highlightForeground': ['--list-highlight-foreground', '#2aaaff'],
      'button.hoverBackground': ['--button-hover-background', '#026ec1'],
      'menu.selectionBackground': ['--menu-selection-background', '#04395e'],
      'quickInputList.focusBackground': ['--quick-input-list-focus-background', '#04395e'],
      'notificationCenterHeader.background': ['--notification-center-header-background', '#303031'],
      'breadcrumb.foreground': ['--breadcrumb-foreground', '#a9a9a9'],
      'breadcrumb.focusForeground': ['--breadcrumb-focus-foreground', '#e8e8e8'],
      'tree.indentGuidesStroke': ['--tree-indent-guides-stroke', '#585858'],
      'gitDecoration.modifiedResourceForeground': [
        '--git-decoration-modified-foreground',
        '#e2c08d',
      ],
      'gitDecoration.deletedResourceForeground': ['--git-decoration-deleted-foreground', '#e07a5f'], // lightened from Dark Modern #c74e39 for WCAG 4.5:1 (ADR-0034)
      'gitDecoration.untrackedResourceForeground': [
        '--git-decoration-untracked-foreground',
        '#73c991',
      ],
      'gitDecoration.ignoredResourceForeground': ['--git-decoration-ignored-foreground', '#8c8c8c'],
      'gitDecoration.conflictingResourceForeground': [
        '--git-decoration-conflicting-foreground',
        '#e4676b',
      ],
      'gitDecoration.addedResourceForeground': ['--git-decoration-added-foreground', '#81b88b'],
    };
    for (const [key, [varName, hex]] of Object.entries(batch3)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: { 'menu.selectionBackground': '#123456', 'breadcrumb.foreground': '#abcdef' },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--menu-selection-background']).toBe('#123456');
    expect(vars['--breadcrumb-foreground']).toBe('#abcdef');
  });

  test('batch 4 keys map to dedicated vars with exact Dark Modern values', () => {
    const batch4: Record<string, [string, string]> = {
      'editor.inactiveSelectionBackground': ['--editor-inactive-selection-background', '#3a3d41'],
      'editor.wordHighlightBackground': ['--editor-word-highlight-background', '#575757b8'],
      'editorWhitespace.foreground': ['--editor-whitespace-foreground', '#9d9d9d'], // Dark Modern alpha value fails WCAG; muted-foreground instead (ADR-0034)
      'editorIndentGuide.activeBackground1': ['--editor-indent-guide-active', '#707070'],
      'editorBracketMatch.background': ['--editor-bracket-match-background', '#0064001a'],
      'editorBracketMatch.border': ['--editor-bracket-match-border', '#888888'],
      'editorError.foreground': ['--editor-error-foreground', '#f14c4c'],
      'editorWarning.foreground': ['--editor-warning-foreground', '#cca700'],
      'editorInfo.foreground': ['--editor-info-foreground', '#3794ff'],
      'editorGutter.background': ['--editor-gutter-background', '#1f1f1f'],
      'editorGutter.modifiedBackground': ['--editor-gutter-modified-background', '#1b81a8'],
      'editorGutter.addedBackground': ['--editor-gutter-added-background', '#487e02'],
      'editorGutter.deletedBackground': ['--editor-gutter-deleted-background', '#f14c4c'],
      'minimap.background': ['--editor-minimap-background', '#1f1f1f'],
      'minimapSlider.background': ['--editor-minimap-slider-background', '#79797933'],
      'editorHoverWidget.background': ['--editor-hover-widget-background', '#252526'],
      'editorSuggestWidget.background': ['--editor-suggest-widget-background', '#252526'],
      'editorSuggestWidget.selectedBackground': [
        '--editor-suggest-widget-selected-background',
        '#04395e',
      ],
    };
    for (const [key, [varName, hex]] of Object.entries(batch4)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: { 'editor.wordHighlightBackground': '#123456', 'minimap.background': '#abcdef' },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--editor-word-highlight-background']).toBe('#123456');
    expect(vars['--editor-minimap-background']).toBe('#abcdef');
  });

  test('batch 5 keys map to dedicated vars with exact Dark Modern values', () => {
    const batch5: Record<string, [string, string]> = {
      'inputOption.activeBackground': ['--input-option-active-background', '#0078d4'],
      'peekView.border': ['--peek-view-border', '#0078d4'],
      'peekViewEditor.background': ['--peek-view-editor-background', '#001f33'],
      'peekViewResult.background': ['--peek-view-result-background', '#252526'],
      'merge.currentHeaderBackground': ['--merge-current-header-background', '#367366'],
      'merge.incomingHeaderBackground': ['--merge-incoming-header-background', '#395f8f'],
      'titleBar.inactiveBackground': ['--titlebar-inactive-background', '#181818'],
    };
    for (const [key, [varName, hex]] of Object.entries(batch5)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: { 'peekView.border': '#123456', 'titleBar.inactiveBackground': '#abcdef' },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--peek-view-border']).toBe('#123456');
    expect(vars['--titlebar-inactive-background']).toBe('#abcdef');
  });

  test('batch 8 notebook keys map to dedicated vars with exact registry values', () => {
    const batch8: Record<string, [string, string]> = {
      'notebook.cellBorderColor': ['--notebook-cell-border', '#37373d'],
      'notebook.focusedEditorBorder': ['--notebook-focused-editor-border', '#0078d4'],
      'notebookStatusSuccessIcon.foreground': ['--notebook-status-success-icon', '#89d185'],
      'notebookEditorOverviewRuler.runningCellForeground': [
        '--notebook-overview-ruler-running-cell',
        '#89d185',
      ],
      'notebookStatusErrorIcon.foreground': ['--notebook-status-error-icon', '#f85149'],
      'notebookStatusRunningIcon.foreground': ['--notebook-status-running-icon', '#cccccc'],
      'notebook.outputContainerBorderColor': ['--notebook-output-container-border', 'transparent'],
      'notebook.outputContainerBackgroundColor': [
        '--notebook-output-container-background',
        'transparent',
      ],
      'notebook.cellToolbarSeparator': ['--notebook-cell-toolbar-separator', '#80808059'],
      'notebook.focusedCellBackground': ['--notebook-focused-cell-background', 'transparent'],
      'notebook.selectedCellBackground': ['--notebook-selected-cell-background', '#37373d'],
      'notebook.cellHoverBackground': ['--notebook-cell-hover-background', 'transparent'],
      'notebook.selectedCellBorder': ['--notebook-selected-cell-border', '#37373d'],
      'notebook.inactiveSelectedCellBorder': [
        '--notebook-inactive-selected-cell-border',
        'transparent',
      ],
      'notebook.focusedCellBorder': ['--notebook-focused-cell-border', '#0078d4'],
      'notebook.inactiveFocusedCellBorder': ['--notebook-inactive-focused-cell-border', '#37373d'],
      'notebook.cellStatusBarItemHoverBackground': [
        '--notebook-cell-statusbar-item-hover-background',
        '#ffffff26',
      ],
      'notebook.cellInsertionIndicator': ['--notebook-cell-insertion-indicator', '#0078d4'],
      'notebookScrollbarSlider.background': ['--notebook-scrollbar-slider-background', '#79797966'],
      'notebookScrollbarSlider.hoverBackground': [
        '--notebook-scrollbar-slider-hover-background',
        '#646464b3',
      ],
      'notebookScrollbarSlider.activeBackground': [
        '--notebook-scrollbar-slider-active-background',
        '#bfbfbf66',
      ],
      'notebook.symbolHighlightBackground': ['--notebook-symbol-highlight-background', '#ffffff0b'],
      'notebook.cellEditorBackground': ['--notebook-cell-editor-background', '#181818'],
      'notebook.editorBackground': ['--notebook-editor-background', '#1f1f1f'],
    };
    for (const [key, [varName, hex]] of Object.entries(batch8)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: { 'notebook.cellBorderColor': '#123456', 'notebook.editorBackground': '#abcdef' },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--notebook-cell-border']).toBe('#123456');
    expect(vars['--notebook-editor-background']).toBe('#abcdef');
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
    expect(vars['--git-decoration-modified-foreground']).toBe('#e2c08d');
    expect(vars['--editor-background']).toBeUndefined();
  });
});
