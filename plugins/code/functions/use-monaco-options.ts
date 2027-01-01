import '@dockflow/plugin-code/functions/monaco';
import { resolveEditorSettingsOptions } from '@dockflow/lib/editor-options/resolve-editor-settings-options';
import type { MonacoEditorOptions } from '@dockflow/lib/monaco';
import { parseThemeVarNumber } from '@dockflow/lib/parse-theme-var-number';
import { getSettingsValues, subscribeSettings, useSetting } from '@dockflow/lib/settings';
import { useResolvedTheme } from '@dockflow/lib/shell-host/use-resolved-theme';
import { useZenMode } from '@dockflow/lib/shell-host/use-zen-mode';
import { computedThemeVar } from '@dockflow/lib/theme';
import { useMemo, useRef, useSyncExternalStore } from 'react';

/**
 * Shared editor options so every Monaco surface (Code, diff, SQL, Diagram,
 * Document source, Settings JSON) matches the shell: --font-mono family,
 * editor.fontSize, density line-height/scrollbar/padding, motion setting,
 * shell scrollbar behaviour, global context menu (no Monaco menu).
 * Caller options win; nested minimap/scrollbar/guides/padding merge.
 */
export function useMonacoOptions(overrides: MonacoEditorOptions = {}): MonacoEditorOptions {
  const resolvedTheme = useResolvedTheme();
  const themeVars = useSetting<unknown>('appearance.themeVars');
  const density = useSetting<string>('appearance.density');
  const motion = useSetting<string>('appearance.motion');
  const editorFontSize = useSetting<number>('editor.fontSize');
  const settingsValues = useSyncExternalStore(
    subscribeSettings,
    getSettingsValues,
    getSettingsValues,
  );
  const zenMode = useZenMode();
  const zenHideLineNumbers = useSetting<boolean>('general.zenHideLineNumbers');
  // Overrides are memoised by value: callers pass inline objects, so the
  // JSON key decides recomputation and the latest object is read via ref.
  const overridesKey = JSON.stringify(overrides);
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;
  return useMemo<MonacoEditorOptions>(() => {
    // Trigger-only deps: themeVars/resolvedTheme changes re-read CSS vars.
    void resolvedTheme;
    void themeVars;
    void overridesKey;
    const { minimap, scrollbar, guides, padding, suggest, hover, ...rest } = overridesRef.current;
    const compact = density === 'compact';
    const spacious = density === 'spacious';
    const reducedMotion =
      motion === 'off' ||
      motion === 'reduced' ||
      (motion !== 'full' &&
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const shellSpacing = Number.parseFloat(computedThemeVar('--main-gap')) || 4;
    // Editor geometry vars (STYLING-ENGINE §T). Line height 0 = density
    // preset; a positive var value is an explicit override.
    const varNumber = (name: string, fallback: number, min: number, max: number) =>
      parseThemeVarNumber(computedThemeVar(name), fallback, min, max);
    const lineHeightVar = varNumber('--editor-line-height', 0, 0, 2.5);
    const editorPaddingY = varNumber('--editor-padding-y', shellSpacing, 0, 32);
    // editor.* settings (general customisation; profiles ship values as
    // layout data). Precedence: stock defaults < settings < caller.
    const fromSettings = resolveEditorSettingsOptions(settingsValues);
    const options: MonacoEditorOptions = {
      fontFamily:
        fromSettings.fontFamily ?? (computedThemeVar('--font-mono') || 'ui-monospace, monospace'),
      fontSize: typeof editorFontSize === 'number' ? editorFontSize : 13,
      lineHeight:
        fromSettings.lineHeight ??
        (lineHeightVar > 0 ? lineHeightVar : compact ? 1.4 : spacious ? 1.7 : 1.55),
      letterSpacing: varNumber('--editor-letter-spacing', 0, -2, 4),
      fontLigatures: fromSettings.fontLigatures,
      automaticLayout: true,
      scrollBeyondLastLine: fromSettings.scrollBeyondLastLine,
      smoothScrolling: fromSettings.smoothScrolling && !reducedMotion,
      cursorStyle: fromSettings.cursorStyle,
      cursorBlinking: reducedMotion ? 'solid' : fromSettings.cursorBlinking,
      cursorSmoothCaretAnimation: reducedMotion ? 'off' : fromSettings.cursorSmoothCaretAnimation,
      cursorWidth: fromSettings.cursorWidth ?? varNumber('--editor-cursor-width', 2, 1, 8),
      renderLineHighlight: fromSettings.renderLineHighlight,
      lineNumbers: zenMode && zenHideLineNumbers !== false ? 'off' : fromSettings.lineNumbers,
      glyphMargin: fromSettings.glyphMargin,
      overviewRulerLanes: fromSettings.overviewRuler ? 3 : 0,
      overviewRulerBorder: fromSettings.overviewRuler,
      wordWrap: fromSettings.wordWrap,
      wordWrapColumn: fromSettings.wordWrapColumn,
      wrappingIndent: fromSettings.wrappingIndent,
      scrollBeyondLastColumn: fromSettings.scrollBeyondLastColumn,
      dragAndDrop: fromSettings.dragAndDrop,
      lineNumbersMinChars: Math.round(varNumber('--editor-line-number-min-chars', 5, 1, 10)),
      lineDecorationsWidth: varNumber('--editor-gutter-width', 10, 0, 40),
      renderWhitespace: fromSettings.renderWhitespace,
      renderControlCharacters: fromSettings.renderControlCharacters,
      occurrencesHighlight: fromSettings.occurrencesHighlight,
      selectionHighlight: fromSettings.selectionHighlight,
      matchBrackets: fromSettings.matchBrackets,
      folding: fromSettings.folding,
      showFoldingControls: fromSettings.showFoldingControls,
      links: fromSettings.links,
      colorDecorators: fromSettings.colorDecorators,
      codeLens: fromSettings.codeLens,
      quickSuggestions: fromSettings.quickSuggestions,
      formatOnType: fromSettings.formatOnType,
      formatOnPaste: fromSettings.formatOnPaste,
      unicodeHighlight: fromSettings.unicodeHighlight,
      bracketPairColorization: fromSettings.bracketPairColorization,
      guides: {
        ...fromSettings.guides,
        bracketPairsHorizontal: fromSettings.guides.bracketPairsHorizontal,
        highlightActiveBracketPair: true,
        ...guides,
      },
      accessibilitySupport: fromSettings.accessibilitySupport,
      screenReaderAnnounceInlineSuggestion: fromSettings.screenReaderAnnounceInlineSuggestion,
      inlineSuggest: fromSettings.inlineSuggest,
      fastScrollSensitivity: fromSettings.fastScrollSensitivity,
      multiCursorModifier: fromSettings.multiCursorModifier,
      minimap: {
        scale: varNumber('--editor-minimap-scale', 1, 0.5, 3),
        maxColumn: Math.round(varNumber('--editor-minimap-max-column', 120, 40, 240)),
        ...fromSettings.minimap,
        ...minimap,
      },
      scrollbar: {
        vertical: 'auto',
        horizontal: 'auto',
        // One scrollbar width everywhere: the adjustable
        // --scrollbar-width token native overflow and the shared
        // ScrollArea already use, not a density-hardcoded size.
        verticalScrollbarSize: Math.round(varNumber('--scrollbar-width', 10, 4, 24)),
        horizontalScrollbarSize: Math.round(varNumber('--scrollbar-width', 10, 4, 24)),
        useShadows: false,
        alwaysConsumeMouseWheel: false,
        ...scrollbar,
      },
      padding: { top: editorPaddingY, bottom: editorPaddingY, ...padding },
      stickyScroll: fromSettings.stickyScroll,
      contextmenu: false,
      mouseWheelZoom: fromSettings.mouseWheelZoom,
      find: { addExtraSpaceOnTop: false, loop: true, ...fromSettings.find },
      suggest: { showIcons: true, preview: true, ...fromSettings.suggest, ...suggest },
      hover: { sticky: true, ...fromSettings.hover, ...hover },
      parameterHints: { ...fromSettings.parameterHints, cycle: true },
      inlayHints: fromSettings.inlayHints,
      ...rest,
    };
    return options;
  }, [
    resolvedTheme,
    themeVars,
    density,
    motion,
    editorFontSize,
    settingsValues,
    zenMode,
    zenHideLineNumbers,
    overridesKey,
  ]);
}
