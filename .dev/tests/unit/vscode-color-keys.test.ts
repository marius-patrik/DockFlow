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
    expect(Object.keys(VSCODE_COLOR_MAP).length).toBe(157);
    expect(new Set(Object.values(VSCODE_COLOR_MAP)).size).toBe(150);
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

  test('batch 14 diff/merge keys map to dedicated vars with exact Dark Modern values', () => {
    const batch14: Record<string, [string, string]> = {
      'diffEditor.insertedLineBackground': ['--diff-editor-inserted-line-background', '#9bb95533'],
      'diffEditor.removedLineBackground': ['--diff-editor-removed-line-background', '#ff000033'],
      'diffEditor.insertedTextBorder': ['--diff-editor-inserted-text-border', 'transparent'],
      'diffEditor.removedTextBorder': ['--diff-editor-removed-text-border', 'transparent'],
      'diffEditorGutter.insertedLineBackground': [
        '--diff-gutter-insert-background-color',
        '#9bb95533',
      ],
      'diffEditorGutter.removedLineBackground': [
        '--diff-gutter-delete-background-color',
        '#ff000033',
      ],
      'diffEditorOverview.insertedForeground': [
        '--diff-editor-overview-inserted-foreground',
        '#9ccc2c66',
      ],
      'diffEditorOverview.removedForeground': [
        '--diff-editor-overview-removed-foreground',
        '#ff000066',
      ],
      'diffEditor.border': ['--diff-editor-border', 'transparent'],
      'diffEditor.diagonalFill': ['--diff-editor-diagonal-fill', '#cccccc33'],
      'diffEditor.unchangedRegionBackground': [
        '--diff-editor-unchanged-region-background',
        '#181818',
      ],
      'diffEditor.unchangedRegionForeground': [
        '--diff-editor-unchanged-region-foreground',
        '#cccccc',
      ],
      'diffEditor.unchangedCodeBackground': [
        '--diff-editor-unchanged-code-background',
        '#74747429',
      ],
      'diffEditor.unchangedRegionShadow': ['--diff-editor-unchanged-region-shadow', '#000000'],
      'diffEditor.move.border': ['--diff-editor-move-border', '#8b8b8b9c'],
      'diffEditor.moveActive.border': ['--diff-editor-move-active-border', '#ffa500'],
      'multiDiffEditor.headerBackground': ['--multi-diff-editor-header-background', '#262626'],
      'multiDiffEditor.background': ['--multi-diff-editor-background', '#1f1f1f'],
      'multiDiffEditor.border': ['--multi-diff-editor-border', '#2b2b2b'],
      'merge.currentContentBackground': ['--merge-current-content-background', '#40c8ae33'],
      'merge.incomingContentBackground': ['--merge-incoming-content-background', '#40a6ff33'],
      'merge.commonHeaderBackground': ['--merge-common-header-background', '#60606066'],
      'merge.commonContentBackground': ['--merge-common-content-background', '#60606029'],
      'merge.border': ['--merge-border', 'transparent'],
    };
    for (const [key, [varName, hex]] of Object.entries(batch14)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: {
        'diffEditor.insertedLineBackground': '#123456',
        'merge.commonHeaderBackground': '#abcdef',
      },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--diff-editor-inserted-line-background']).toBe('#123456');
    expect(vars['--merge-common-header-background']).toBe('#abcdef');
  });
});

describe('VSCODE_COLOR_MAP batch 15 (bracket highlight)', () => {
  test('batch 15 bracket keys map to dedicated vars with exact Dark Modern values', () => {
    // Upstream registerColor defaults (Dark Modern sets none): levels
    // 1-3 gold/orchid/blue, 4-6 transparent (colourisation cycles 1-3),
    // unexpected rgba(255, 18, 18, 0.8).
    const levels = ['#ffd700', '#da70d6', '#179fff', '#00000000', '#00000000', '#00000000'];
    levels.forEach((hex, index) => {
      const key = `editorBracketHighlight.foreground${index + 1}`;
      expect(VSCODE_COLOR_MAP[key], key).toBe(`--editor-bracket-highlight-foreground-${index + 1}`);
      expect(darkVars[`--editor-bracket-highlight-foreground-${index + 1}`], key).toBe(hex);
    });
    const unexpected = 'editorBracketHighlight.unexpectedBracket.foreground';
    expect(VSCODE_COLOR_MAP[unexpected]).toBe('--editor-bracket-highlight-unexpected-foreground');
    expect(darkVars['--editor-bracket-highlight-unexpected-foreground']).toBe('#ff1212cc');
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: { 'editorBracketHighlight.foreground1': '#123456', [unexpected]: '#abcdef' },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as { dark: Record<string, string> }
    ).dark;
    expect(vars['--editor-bracket-highlight-foreground-1']).toBe('#123456');
    expect(vars['--editor-bracket-highlight-unexpected-foreground']).toBe('#abcdef');
  });

  test('batch 13 peek view keys map to dedicated vars with exact Dark Modern values', () => {
    const batch13: Record<string, [string, string]> = {
      'peekViewTitle.background': ['--peek-view-title-background', '#252526'],
      'peekViewTitleLabel.foreground': ['--peek-view-title-label-foreground', '#ffffff'],
      'peekViewTitleDescription.foreground': [
        '--peek-view-title-description-foreground',
        '#ccccccb3',
      ],
      'peekViewResult.fileForeground': ['--peek-view-result-file-foreground', '#ffffff'],
      'peekViewResult.lineForeground': ['--peek-view-result-line-foreground', '#bbbbbb'],
      'peekViewResult.selectionBackground': [
        '--peek-view-result-selection-background',
        '#3399ff33',
      ],
      'peekViewResult.selectionForeground': ['--peek-view-result-selection-foreground', '#ffffff'],
      'peekViewResult.matchHighlightBackground': [
        '--peek-view-result-match-highlight-background',
        '#bb800966',
      ],
      'peekViewEditorGutter.background': ['--peek-view-editor-gutter-background', '#001f33'],
      'peekViewEditorStickyScroll.background': [
        '--peek-view-editor-sticky-scroll-background',
        '#001f33',
      ],
      'peekViewEditorStickyScrollGutter.background': [
        '--peek-view-editor-sticky-scroll-gutter-background',
        '#001f33',
      ],
      'peekViewEditor.matchHighlightBackground': [
        '--peek-view-editor-match-highlight-background',
        '#bb800966',
      ],
      'peekViewEditor.matchHighlightBorder': [
        '--peek-view-editor-match-highlight-border',
        'transparent',
      ],
    };
    for (const [key, [varName, hex]] of Object.entries(batch13)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: {
        'peekViewTitle.background': '#123456',
        'peekViewResult.selectionBackground': '#abcdef',
      },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--peek-view-title-background']).toBe('#123456');
    expect(vars['--peek-view-result-selection-background']).toBe('#abcdef');
  });

  test('batch 12 settings keys map to dedicated vars with exact Dark Modern values', () => {
    const batch12: Record<string, [string, string]> = {
      'settings.headerForeground': ['--settings-header-foreground', '#ffffff'],
      'settings.settingsHeaderHoverForeground': ['--settings-header-hover-foreground', '#ffffffb3'],
      'settings.modifiedItemIndicator': ['--settings-modified-item-indicator', '#bb800966'],
      'settings.headerBorder': ['--settings-header-border', '#2b2b2b'],
      'settings.sashBorder': ['--settings-sash-border', '#2b2b2b'],
      'settings.dropdownBackground': ['--settings-dropdown-background', '#313131'],
      'settings.dropdownForeground': ['--settings-dropdown-foreground', '#cccccc'],
      'settings.dropdownBorder': ['--settings-dropdown-border', '#3c3c3c'],
      'settings.dropdownListBorder': ['--settings-dropdown-list-border', '#cccccc33'],
      'settings.checkboxBackground': ['--settings-checkbox-background', '#313131'],
      'settings.checkboxForeground': ['--settings-checkbox-foreground', '#cccccc'],
      'settings.checkboxBorder': ['--settings-checkbox-border', '#3c3c3c'],
      'settings.textInputBackground': ['--settings-text-input-background', '#313131'],
      'settings.textInputForeground': ['--settings-text-input-foreground', '#cccccc'],
      'settings.textInputBorder': ['--settings-text-input-border', '#3c3c3c'],
      'settings.numberInputBackground': ['--settings-number-input-background', '#313131'],
      'settings.numberInputForeground': ['--settings-number-input-foreground', '#cccccc'],
      'settings.numberInputBorder': ['--settings-number-input-border', '#3c3c3c'],
      'settings.focusedRowBackground': ['--settings-focused-row-background', '#2a2d2e99'],
      'settings.rowHoverBackground': ['--settings-row-hover-background', '#2a2d2e4d'],
      'settings.focusedRowBorder': ['--settings-focused-row-border', '#0078d4'],
    };
    for (const [key, [varName, hex]] of Object.entries(batch12)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: { 'settings.headerForeground': '#123456', 'settings.focusedRowBorder': '#abcdef' },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--settings-header-foreground']).toBe('#123456');
    expect(vars['--settings-focused-row-border']).toBe('#abcdef');
  });

  test('batch 11 symbolIcon keys map to dedicated vars with exact registry values', () => {
    const batch11: Record<string, [string, string]> = {
      'symbolIcon.arrayForeground': ['--symbol-icon-array-foreground', '#cccccc'],
      'symbolIcon.booleanForeground': ['--symbol-icon-boolean-foreground', '#cccccc'],
      'symbolIcon.classForeground': ['--symbol-icon-class-foreground', '#ee9d28'],
      'symbolIcon.colorForeground': ['--symbol-icon-color-foreground', '#cccccc'],
      'symbolIcon.constantForeground': ['--symbol-icon-constant-foreground', '#cccccc'],
      'symbolIcon.constructorForeground': ['--symbol-icon-constructor-foreground', '#b180d7'],
      'symbolIcon.enumeratorForeground': ['--symbol-icon-enumerator-foreground', '#ee9d28'],
      'symbolIcon.enumeratorMemberForeground': [
        '--symbol-icon-enumerator-member-foreground',
        '#75beff',
      ],
      'symbolIcon.eventForeground': ['--symbol-icon-event-foreground', '#ee9d28'],
      'symbolIcon.fieldForeground': ['--symbol-icon-field-foreground', '#75beff'],
      'symbolIcon.fileForeground': ['--symbol-icon-file-foreground', '#cccccc'],
      'symbolIcon.folderForeground': ['--symbol-icon-folder-foreground', '#cccccc'],
      'symbolIcon.functionForeground': ['--symbol-icon-function-foreground', '#b180d7'],
      'symbolIcon.interfaceForeground': ['--symbol-icon-interface-foreground', '#75beff'],
      'symbolIcon.keyForeground': ['--symbol-icon-key-foreground', '#cccccc'],
      'symbolIcon.keywordForeground': ['--symbol-icon-keyword-foreground', '#cccccc'],
      'symbolIcon.methodForeground': ['--symbol-icon-method-foreground', '#b180d7'],
      'symbolIcon.moduleForeground': ['--symbol-icon-module-foreground', '#cccccc'],
      'symbolIcon.namespaceForeground': ['--symbol-icon-namespace-foreground', '#cccccc'],
      'symbolIcon.nullForeground': ['--symbol-icon-null-foreground', '#cccccc'],
      'symbolIcon.numberForeground': ['--symbol-icon-number-foreground', '#cccccc'],
      'symbolIcon.objectForeground': ['--symbol-icon-object-foreground', '#cccccc'],
      'symbolIcon.operatorForeground': ['--symbol-icon-operator-foreground', '#cccccc'],
      'symbolIcon.packageForeground': ['--symbol-icon-package-foreground', '#cccccc'],
      'symbolIcon.propertyForeground': ['--symbol-icon-property-foreground', '#cccccc'],
      'symbolIcon.referenceForeground': ['--symbol-icon-reference-foreground', '#cccccc'],
      'symbolIcon.snippetForeground': ['--symbol-icon-snippet-foreground', '#cccccc'],
      'symbolIcon.stringForeground': ['--symbol-icon-string-foreground', '#cccccc'],
      'symbolIcon.structForeground': ['--symbol-icon-struct-foreground', '#cccccc'],
      'symbolIcon.textForeground': ['--symbol-icon-text-foreground', '#cccccc'],
      'symbolIcon.typeParameterForeground': ['--symbol-icon-type-parameter-foreground', '#cccccc'],
      'symbolIcon.unitForeground': ['--symbol-icon-unit-foreground', '#cccccc'],
      'symbolIcon.variableForeground': ['--symbol-icon-variable-foreground', '#75beff'],
    };
    for (const [key, [varName, hex]] of Object.entries(batch11)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: {
        'symbolIcon.classForeground': '#123456',
        'symbolIcon.variableForeground': '#abcdef',
      },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--symbol-icon-class-foreground']).toBe('#123456');
    expect(vars['--symbol-icon-variable-foreground']).toBe('#abcdef');
  });

  test('batch 10 inlineChat keys map to dedicated vars with exact registry values', () => {
    const batch10: Record<string, [string, string]> = {
      'inlineChat.foreground': ['--inline-chat-foreground', '#cccccc'],
      'inlineChat.background': ['--inline-chat-background', '#202020'],
      'inlineChat.border': ['--inline-chat-border', '#cccccc33'],
      'inlineChat.shadow': ['--inline-chat-shadow', '#0000005c'],
      'inlineChatInput.border': ['--inline-chat-input-border', '#cccccc33'],
      'inlineChatInput.focusBorder': ['--inline-chat-input-focus-border', '#0078d4'],
      'inlineChatInput.placeholderForeground': [
        '--inline-chat-input-placeholder-foreground',
        '#989898',
      ],
      'inlineChatInput.background': ['--inline-chat-input-background', '#313131'],
      'inlineChatDiff.inserted': ['--inline-chat-diff-inserted-background', '#9ccc2c1a'],
      'editorOverviewRuler.inlineChatInserted': [
        '--inline-chat-overview-ruler-inserted',
        '#9ccc2c1f',
      ],
      'editorMinimap.inlineChatInserted': ['--inline-chat-minimap-inserted', '#9ccc2c1f'],
      'inlineChatDiff.removed': ['--inline-chat-diff-removed-background', '#ff00001a'],
      'editorOverviewRuler.inlineChatRemoved': [
        '--inline-chat-overview-ruler-removed',
        '#ff00001f',
      ],
    };
    for (const [key, [varName, hex]] of Object.entries(batch10)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: { 'inlineChat.background': '#123456', 'inlineChatInput.focusBorder': '#abcdef' },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--inline-chat-background']).toBe('#123456');
    expect(vars['--inline-chat-input-focus-border']).toBe('#abcdef');
  });

  test('batch 9 chat keys map to dedicated vars with exact registry values', () => {
    const batch9: Record<string, [string, string]> = {
      'agentStatusIndicator.background': ['--agent-status-indicator-background', '#ffffff0d'],
      'chat.requestBorder': ['--chat-request-border', '#ffffff1a'],
      'chat.requestBackground': ['--chat-request-background', '#1f1f1f9e'],
      'chat.statusBackground': ['--chat-status-background', '#cccccc14'],
      'chat.sessionStateIndicator.inProgressBorder': [
        '--chat-session-in-progress-border',
        '#cca700',
      ],
      'chat.sessionStateIndicator.unvisitedBorder': ['--chat-session-unvisited-border', '#89d185'],
      'chat.sessionStateIndicator.needsInputBorder': [
        '--chat-session-needs-input-border',
        '#f85149',
      ],
      'chat.slashCommandBackground': ['--chat-slash-command-background', '#26477866'],
      'chat.slashCommandForeground': ['--chat-slash-command-foreground', '#85b6ff'],
      'chat.avatarBackground': ['--chat-avatar-background', '#1f1f1f'],
      'chat.avatarForeground': ['--chat-avatar-foreground', '#cccccc'],
      'chat.editedFileForeground': ['--chat-edited-file-foreground', '#e2c08d'],
      'chat.requestCodeBorder': ['--chat-request-code-border', '#004972b8'],
      'chat.requestBubbleBackground': ['--chat-request-bubble-background', '#264f784d'],
      'chat.requestBubbleHoverBackground': ['--chat-request-bubble-hover-background', '#264f7899'],
      'chat.checkpointSeparator': ['--chat-checkpoint-separator', '#585858'],
      'chat.linesAddedForeground': ['--chat-lines-added-foreground', '#54b054'],
      'chat.linesRemovedForeground': ['--chat-lines-removed-foreground', '#fc6a6a'],
      'chat.findMatchHighlightBackground': ['--chat-find-match-highlight-background', '#ea5c0055'],
      'chat.findMatchBackground': ['--chat-find-match-background', '#ea5c00aa'],
      'chat.thinkingShimmer': ['--chat-thinking-shimmer', '#ffffff'],
      'chat.workingProgressStableIconForeground': [
        '--chat-working-progress-stable-icon-foreground',
        '#007acc',
      ],
      'chat.workingProgressInsidersIconForeground': [
        '--chat-working-progress-insiders-icon-foreground',
        '#24bfa5',
      ],
      'chat.inputWorkingBorderColor1': ['--chat-input-working-border', '#0078d4'],
      'chat.voiceGlowBaseColor': ['--chat-voice-glow-base', '#0078d4'],
      'chat.voiceListeningGlow': ['--chat-voice-listening-glow', 'transparent'],
      'chat.dictationActiveMicGlow': ['--chat-dictation-active-mic-glow', '#0078d4'],
    };
    for (const [key, [varName, hex]] of Object.entries(batch9)) {
      expect(VSCODE_COLOR_MAP[key], key).toBe(varName);
      expect(darkVars[varName], key).toBe(hex);
    }
    const profile = vscodeThemeProfile({
      name: 'Fixture Dark',
      type: 'dark',
      colors: { 'chat.requestBorder': '#123456', 'chat.avatarBackground': '#abcdef' },
    });
    if (!profile?.layers.color) throw new Error('expected colour profile');
    const vars = (
      profile.layers.color.settings['appearance.themeVars'] as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--chat-request-border']).toBe('#123456');
    expect(vars['--chat-avatar-background']).toBe('#abcdef');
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
