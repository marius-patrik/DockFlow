import { mixColors } from '@dockflow/lib/color/mix-colors';
import { withAlpha } from '@dockflow/lib/color/with-alpha';
import { parseThemeVarNumber } from '@dockflow/lib/parse-theme-var-number';
import { computedThemeVar, themeColorHex } from '@dockflow/lib/theme';

function hexVar(name: string, fallback: string): string {
  // Normalise ALL colours: expand #rgb/#rgba, convert oklch/rgba, safe
  // fallback — Monaco rejects short hex ("Illegal value for token color").
  return themeColorHex(name, fallback);
}

/** Shell-palette colours Monaco derives its chrome from (see build-monaco-theme). */
export function monacoThemePalette(dark: boolean) {
  const bg = hexVar('--editor-background', dark ? '#1e1e1e' : '#ffffff');
  const fg = hexVar('--editor-foreground', dark ? '#d4d4d4' : '#000000');
  const mutedFg = hexVar('--muted-foreground', dark ? '#a3a3a3' : '#737373');
  const border = hexVar('--editor-widget-border', dark ? '#454545' : '#c8c8c8');
  const widgetBg = hexVar('--editor-widget-background', dark ? '#252526' : '#f3f3f3');
  const widgetFg = hexVar('--editor-widget-foreground', fg);
  const accent = hexVar('--accent', dark ? '#262626' : '#f5f5f5');
  const accentFg = hexVar('--accent-foreground', fg);
  const highlight = hexVar('--highlight-color', hexVar('--primary', fg));
  const ring = hexVar('--ring', highlight);
  const selection = hexVar('--editor-selection', dark ? '#264f78' : '#add6ff');
  const lineHighlight = withAlpha(hexVar('--editor-line-highlight', accent), dark ? 0.5 : 0.65);
  const inputBg = hexVar('--background', bg);
  const inputBorder = hexVar('--input', border);
  const destructive = hexVar('--destructive', '#f14c4c');
  const warning = hexVar('--warning', '#cca700');
  const success = hexVar('--success', '#23d18b');
  const info = hexVar('--info', '#3794ff');
  const scrollbarThumb = hexVar('--scrollbar-thumb', dark ? '#ffffff2e' : '#00000038');
  const scrollbarThumbHover = hexVar('--scrollbar-thumb-hover', scrollbarThumb);
  const scrollbarThumbActive = hexVar('--scrollbar-thumb-active', scrollbarThumbHover);
  const rulerForeground = hexVar('--editor-ruler-foreground', border);
  // Bracket colourisation levels: dedicated vars default (registry) to
  // the token vars below, so stock is unchanged; profiles (VS Code Dark
  // Modern) set exact levels, transparent 4-6 cycling back to 1-3.
  const bracket = [
    hexVar('--editor-bracket-highlight-foreground-1', hexVar('--editor-keyword', '#bc3fbc')),
    hexVar('--editor-bracket-highlight-foreground-2', hexVar('--editor-function', '#2472c8')),
    hexVar('--editor-bracket-highlight-foreground-3', hexVar('--editor-type', '#11a8cd')),
    hexVar('--editor-bracket-highlight-foreground-4', hexVar('--editor-string', '#0dbc79')),
    hexVar('--editor-bracket-highlight-foreground-5', hexVar('--editor-number', '#e5e510')),
    hexVar('--editor-bracket-highlight-foreground-6', hexVar('--editor-tag', '#cd3131')),
  ];
  const bracketUnexpected = hexVar('--editor-bracket-highlight-unexpected-foreground', destructive);
  const findMatch = hexVar('--editor-find-match-background', dark ? '#515c6a' : '#a8ac94');
  const findMatchBorder = hexVar('--editor-find-match-border', highlight);
  const findMatchHighlight = hexVar(
    '--editor-find-match-highlight-background',
    withAlpha(highlight, 0.22),
  );
  const cursor = hexVar('--editor-cursor', highlight);
  const lineNumber = hexVar('--editor-line-number', mutedFg);
  const lineNumberActive = hexVar('--editor-line-number-active', fg);
  const indentGuide = hexVar('--editor-indent-guide', border);
  const inactiveSelection = hexVar(
    '--editor-inactive-selection-background',
    withAlpha(selection, 0.45),
  );
  const wordHighlight = hexVar('--editor-word-highlight-background', withAlpha(highlight, 0.13));
  const whitespace = hexVar('--editor-whitespace-foreground', withAlpha(mutedFg, 0.35));
  const indentGuideActive = hexVar('--editor-indent-guide-active', withAlpha(highlight, 0.55));
  const bracketMatchBackground = hexVar(
    '--editor-bracket-match-background',
    withAlpha(highlight, 0.18),
  );
  const bracketMatchBorder = hexVar('--editor-bracket-match-border', withAlpha(highlight, 0.6));
  const editorError = hexVar('--editor-error-foreground', destructive);
  const editorWarning = hexVar('--editor-warning-foreground', warning);
  const editorInfo = hexVar('--editor-info-foreground', info);
  const gutterBackground = hexVar('--editor-gutter-background', bg);
  const gutterModified = hexVar('--editor-gutter-modified-background', info);
  const gutterAdded = hexVar('--editor-gutter-added-background', success);
  const gutterDeleted = hexVar('--editor-gutter-deleted-background', destructive);
  const minimapBackground = hexVar('--editor-minimap-background', bg);
  const minimapSliderBackground = hexVar(
    '--editor-minimap-slider-background',
    withAlpha(mutedFg, 0.18),
  );
  const hoverWidgetBackground = hexVar('--editor-hover-widget-background', widgetBg);
  const suggestWidgetBackground = hexVar('--editor-suggest-widget-background', widgetBg);
  const suggestWidgetSelectedBackground = hexVar(
    '--editor-suggest-widget-selected-background',
    accent,
  );
  const inputOptionActiveBackground = hexVar(
    '--input-option-active-background',
    withAlpha(highlight, 0.25),
  );
  const peekViewBorder = hexVar('--peek-view-border', highlight);
  const peekViewEditorBackground = hexVar('--peek-view-editor-background', bg);
  const peekViewResultBackground = hexVar(
    '--peek-view-result-background',
    mixColors(widgetBg, bg, 0.4),
  );
  const peekViewTitleBackground = hexVar('--peek-view-title-background', widgetBg);
  const peekViewTitleLabelForeground = hexVar('--peek-view-title-label-foreground', widgetFg);
  const peekViewTitleDescriptionForeground = hexVar(
    '--peek-view-title-description-foreground',
    mutedFg,
  );
  const peekViewResultFileForeground = hexVar('--peek-view-result-file-foreground', widgetFg);
  const peekViewResultLineForeground = hexVar('--peek-view-result-line-foreground', mutedFg);
  const peekViewResultSelectionBackground = hexVar(
    '--peek-view-result-selection-background',
    accent,
  );
  const peekViewResultSelectionForeground = hexVar(
    '--peek-view-result-selection-foreground',
    accentFg,
  );
  const peekViewResultMatchHighlightBackground = hexVar(
    '--peek-view-result-match-highlight-background',
    findMatchHighlight,
  );
  const peekViewEditorGutterBackground = hexVar(
    '--peek-view-editor-gutter-background',
    peekViewEditorBackground,
  );
  const peekViewEditorStickyScrollBackground = hexVar(
    '--peek-view-editor-sticky-scroll-background',
    peekViewEditorBackground,
  );
  const peekViewEditorStickyScrollGutterBackground = hexVar(
    '--peek-view-editor-sticky-scroll-gutter-background',
    peekViewEditorBackground,
  );
  const peekViewEditorMatchHighlightBackground = hexVar(
    '--peek-view-editor-match-highlight-background',
    findMatchHighlight,
  );
  // Upstream registry default is null (no border) outside high contrast.
  const peekViewEditorMatchHighlightBorder = hexVar(
    '--peek-view-editor-match-highlight-border',
    '#00000000',
  );
  const mergeCurrentHeaderBackground = hexVar(
    '--merge-current-header-background',
    withAlpha(success, 0.35),
  );
  const mergeIncomingHeaderBackground = hexVar(
    '--merge-incoming-header-background',
    withAlpha(info, 0.35),
  );
  const primary = hexVar('--primary', highlight);
  const primaryForeground = hexVar('--primary-foreground', bg);
  const diffInsert = hexVar('--diff-code-insert-background-color', dark ? '#1d3325' : '#e6ffed');
  const diffDelete = hexVar('--diff-code-delete-background-color', dark ? '#3d1d1d' : '#ffeef0');
  const diffInsertWord = hexVar(
    '--diff-code-insert-edit-background-color',
    dark ? '#2a5a3a' : '#acf2bd',
  );
  const diffGutterInsert = hexVar('--diff-gutter-insert-background-color', diffInsert);
  const diffGutterDelete = hexVar('--diff-gutter-delete-background-color', diffDelete);
  const diffDeleteWord = hexVar(
    '--diff-code-delete-edit-background-color',
    dark ? '#6e2a2a' : '#fdb8c0',
  );
  const diffInsertedLineBackground = hexVar('--diff-editor-inserted-line-background', diffInsert);
  const diffRemovedLineBackground = hexVar('--diff-editor-removed-line-background', diffDelete);
  const diffInsertedTextBorder = hexVar('--diff-editor-inserted-text-border', '#00000000');
  const diffRemovedTextBorder = hexVar('--diff-editor-removed-text-border', '#00000000');
  const diffOverviewInsertedForeground = hexVar(
    '--diff-editor-overview-inserted-foreground',
    success,
  );
  const diffOverviewRemovedForeground = hexVar(
    '--diff-editor-overview-removed-foreground',
    destructive,
  );
  const diffEditorBorder = hexVar('--diff-editor-border', border);
  const diffDiagonalFill = hexVar('--diff-editor-diagonal-fill', withAlpha(border, 0.7));
  const diffUnchangedRegionBackground = hexVar(
    '--diff-editor-unchanged-region-background',
    widgetBg,
  );
  const diffUnchangedRegionForeground = hexVar('--diff-editor-unchanged-region-foreground', fg);
  const diffUnchangedCodeBackground = hexVar(
    '--diff-editor-unchanged-code-background',
    withAlpha(mutedFg, 0.16),
  );
  const diffUnchangedRegionShadow = hexVar('--diff-editor-unchanged-region-shadow', '#000000');
  const diffMoveBorder = hexVar('--diff-editor-move-border', mutedFg);
  const diffMoveActiveBorder = hexVar('--diff-editor-move-active-border', warning);
  const multiDiffHeaderBackground = hexVar('--multi-diff-editor-header-background', widgetBg);
  const multiDiffBackground = hexVar('--multi-diff-editor-background', bg);
  const multiDiffBorder = hexVar('--multi-diff-editor-border', border);
  const mergeCurrentContentBackground = hexVar(
    '--merge-current-content-background',
    withAlpha(success, 0.16),
  );
  const mergeIncomingContentBackground = hexVar(
    '--merge-incoming-content-background',
    withAlpha(info, 0.16),
  );
  const mergeCommonHeaderBackground = hexVar(
    '--merge-common-header-background',
    withAlpha(mutedFg, 0.4),
  );
  const mergeCommonContentBackground = hexVar(
    '--merge-common-content-background',
    withAlpha(mutedFg, 0.16),
  );
  const mergeBorder = hexVar('--merge-border', border);
  return {
    bg,
    fg,
    mutedFg,
    border,
    widgetBg,
    widgetFg,
    accent,
    accentFg,
    highlight,
    ring,
    selection,
    lineHighlight,
    inputBg,
    inputBorder,
    destructive,
    warning,
    success,
    info,
    scrollbarThumb,
    scrollbarThumbHover,
    scrollbarThumbActive,
    rulerForeground,
    bracket,
    bracketUnexpected,
    diffInsert,
    diffDelete,
    diffInsertWord,
    diffDeleteWord,
    diffGutterInsert,
    diffGutterDelete,
    findMatch,
    findMatchBorder,
    findMatchHighlight,
    cursor,
    lineNumber,
    lineNumberActive,
    indentGuide,
    inactiveSelection,
    wordHighlight,
    whitespace,
    indentGuideActive,
    bracketMatchBackground,
    bracketMatchBorder,
    editorError,
    editorWarning,
    editorInfo,
    gutterBackground,
    gutterModified,
    gutterAdded,
    gutterDeleted,
    minimapBackground,
    minimapSliderBackground,
    hoverWidgetBackground,
    suggestWidgetBackground,
    suggestWidgetSelectedBackground,
    inputOptionActiveBackground,
    peekViewBorder,
    peekViewEditorBackground,
    peekViewResultBackground,
    peekViewTitleBackground,
    peekViewTitleLabelForeground,
    peekViewTitleDescriptionForeground,
    peekViewResultFileForeground,
    peekViewResultLineForeground,
    peekViewResultSelectionBackground,
    peekViewResultSelectionForeground,
    peekViewResultMatchHighlightBackground,
    peekViewEditorGutterBackground,
    peekViewEditorStickyScrollBackground,
    peekViewEditorStickyScrollGutterBackground,
    peekViewEditorMatchHighlightBackground,
    peekViewEditorMatchHighlightBorder,
    mergeCurrentHeaderBackground,
    mergeIncomingHeaderBackground,
    diffInsertedLineBackground,
    diffRemovedLineBackground,
    diffInsertedTextBorder,
    diffRemovedTextBorder,
    diffOverviewInsertedForeground,
    diffOverviewRemovedForeground,
    diffEditorBorder,
    diffDiagonalFill,
    diffUnchangedRegionBackground,
    diffUnchangedRegionForeground,
    diffUnchangedCodeBackground,
    diffUnchangedRegionShadow,
    diffMoveBorder,
    diffMoveActiveBorder,
    multiDiffHeaderBackground,
    multiDiffBackground,
    multiDiffBorder,
    mergeCurrentContentBackground,
    mergeIncomingContentBackground,
    mergeCommonHeaderBackground,
    mergeCommonContentBackground,
    mergeBorder,
    primary,
    primaryForeground,
    // Minimap foreground opacity var (§T); 0.75 = the previous fixed
    // #000000c0/#ffffffc0 alpha.
    minimapOpacity: parseThemeVarNumber(computedThemeVar('--editor-minimap-opacity'), 0.75, 0, 1),
  };
}
