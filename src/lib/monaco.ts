import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { buildMonacoTheme } from '@/lib/build-monaco-theme';
import { readClipboardText, registerClipboardProvider, writeClipboardText } from '@/lib/clipboard';
import { resolveEditorSettingsOptions } from '@/lib/editor-options/resolve-editor-settings-options';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import { getSettingsValues, subscribeSettings, useSetting } from '@/lib/settings';
import { computedThemeVar } from '@/lib/theme';
import { resolveEditorCursorBlinking, resolveEditorCursorStyle } from '@/lib/transient-motion';
import { useAppStore } from '@/store/app-store';

self.MonacoEnvironment = {
  getWorker: (_workerId, label) => {
    if (label === 'typescript' || label === 'javascript') {
      return new Worker(
        new URL('monaco-editor/language/typescript/ts.worker.js', import.meta.url),
        { type: 'module' },
      );
    }
    if (label === 'json') {
      return new Worker(new URL('monaco-editor/language/json/json.worker.js', import.meta.url), {
        type: 'module',
      });
    }
    if (label === 'css' || label === 'scss' || label === 'less') {
      return new Worker(new URL('monaco-editor/language/css/css.worker.js', import.meta.url), {
        type: 'module',
      });
    }
    if (label === 'html' || label === 'handlebars' || label === 'razor') {
      return new Worker(new URL('monaco-editor/language/html/html.worker.js', import.meta.url), {
        type: 'module',
      });
    }
    return new Worker(new URL('monaco-editor/editor/editor.worker.js', import.meta.url), {
      type: 'module',
    });
  },
};

loader.config({ monaco });

export { monaco };

/**
 * Apply the Dockflow Monaco theme and keep it applied: re-derives when the
 * resolved mode, theme stack, accent, density or highlight style change,
 * and whenever <html> style/class/data attributes mutate (profile applies
 * and theme-editor edits land there even if a setting identity is reused).
 */
export function useMonacoTheme(): string {
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);
  const themeVars = useSetting<unknown>('appearance.themeVars');
  const accentColor = useSetting<unknown>('appearance.accentColor');
  const density = useSetting<unknown>('appearance.density');
  const highlightStyle = useSetting<unknown>('appearance.highlightStyle');
  // biome-ignore lint/correctness/useExhaustiveDependencies: settings re-apply theme from CSS vars
  useEffect(() => {
    const dark = resolvedTheme === 'dark';
    const apply = () => {
      try {
        monaco.editor.defineTheme('dockflow', buildMonacoTheme(dark));
        monaco.editor.setTheme('dockflow');
      } catch (error) {
        // A bad theme variable must never crash a panel; keep the base theme.
        console.warn('Dockflow Monaco theme failed, keeping base theme', error);
        try {
          monaco.editor.setTheme(dark ? 'vs-dark' : 'vs');
        } catch {
          // Nothing sensible left to do.
        }
      }
    };
    apply();
    let frame = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'class', 'data-density', 'data-highlight-style'],
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [resolvedTheme, themeVars, accentColor, density, highlightStyle]);
  return 'dockflow';
}

export type MonacoEditorOptions = monaco.editor.IStandaloneEditorConstructionOptions &
  monaco.editor.IDiffEditorConstructionOptions;

/**
 * Shared editor options so every Monaco surface (Code, diff, SQL, Diagram,
 * Document source, Settings JSON) matches the shell: --font-mono family,
 * editor.fontSize, density line-height/scrollbar/padding, motion setting,
 * shell scrollbar behaviour, global context menu (no Monaco menu).
 * Caller options win; nested minimap/scrollbar/guides/padding merge.
 */
export function useMonacoOptions(overrides: MonacoEditorOptions = {}): MonacoEditorOptions {
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);
  const themeVars = useSetting<unknown>('appearance.themeVars');
  const density = useSetting<string>('appearance.density');
  const motion = useSetting<string>('appearance.motion');
  const editorFontSize = useSetting<number>('editor.fontSize');
  const settingsValues = useSyncExternalStore(
    subscribeSettings,
    getSettingsValues,
    getSettingsValues,
  );
  const editorCursorStyle = useSetting<string>('editor.cursorStyle');
  const editorCursorBlinking = useSetting<string>('editor.cursorBlinking');
  const zenMode = useAppStore((state) => state.zenMode);
  const zenHideLineNumbers = useSetting<boolean>('general.zenHideLineNumbers');
  const { minimap, scrollbar, guides, padding, suggest, hover, ...rest } = overrides;
  // biome-ignore lint/correctness/useExhaustiveDependencies: themeVars/density re-read CSS vars
  return useMemo<MonacoEditorOptions>(() => {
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
      scrollBeyondLastLine: false,
      smoothScrolling: !reducedMotion,
      cursorStyle: resolveEditorCursorStyle(editorCursorStyle),
      cursorBlinking: reducedMotion ? 'solid' : resolveEditorCursorBlinking(editorCursorBlinking),
      cursorSmoothCaretAnimation: reducedMotion ? 'off' : 'on',
      cursorWidth: varNumber('--editor-cursor-width', 2, 1, 8),
      renderLineHighlight: 'gutter',
      lineNumbers: zenMode && zenHideLineNumbers !== false ? 'off' : 'on',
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
        bracketPairsHorizontal: false,
        highlightActiveBracketPair: true,
        ...guides,
      },
      accessibilitySupport: fromSettings.accessibilitySupport,
      screenReaderAnnounceInlineSuggestion: fromSettings.screenReaderAnnounceInlineSuggestion,
      inlineSuggest: fromSettings.inlineSuggest,
      fastScrollSensitivity: fromSettings.fastScrollSensitivity,
      multiCursorModifier: fromSettings.multiCursorModifier,
      minimap: {
        enabled: false,
        side: 'right',
        showSlider: 'mouseover',
        scale: varNumber('--editor-minimap-scale', 1, 0.5, 3),
        maxColumn: Math.round(varNumber('--editor-minimap-max-column', 120, 40, 240)),
        ...fromSettings.minimap,
        ...minimap,
      },
      scrollbar: {
        vertical: 'auto',
        horizontal: 'auto',
        verticalScrollbarSize: compact ? 10 : spacious ? 14 : 12,
        horizontalScrollbarSize: compact ? 10 : spacious ? 14 : 12,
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
      hover: { enabled: 'on', sticky: true, ...fromSettings.hover, ...hover },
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
    editorCursorStyle,
    editorCursorBlinking,
    zenMode,
    zenHideLineNumbers,
    JSON.stringify(overrides),
  ]);
}

/**
 * Register cut/copy/paste/select-all for a Monaco editor with the global
 * context menu (lib/clipboard provider registry), so right-click in code
 * editors uses Dockflow's menu + history instead of Monaco's own.
 * Call from onMount; returns a disposer for editor.onDidDispose.
 */
export function registerMonacoClipboard(editor: monaco.editor.IStandaloneCodeEditor): () => void {
  const node = editor.getDomNode();
  if (!node) return () => undefined;
  const selectionText = () => {
    const selection = editor.getSelection();
    const model = editor.getModel();
    if (!selection || !model || selection.isEmpty()) return '';
    return model.getValueInRange(selection);
  };
  const readOnly = () => Boolean(editor.getOption(monaco.editor.EditorOption.readOnly));
  return registerClipboardProvider(node, {
    canCut: () => !readOnly() && Boolean(selectionText()),
    canCopy: () => Boolean(selectionText()),
    canPaste: () => !readOnly(),
    canSelectAll: () => true,
    copy: async () => {
      const text = selectionText();
      if (text) await writeClipboardText(text, { source: 'Code editor' });
      editor.focus();
    },
    cut: async () => {
      const text = selectionText();
      if (!text || readOnly()) return;
      await writeClipboardText(text, { source: 'Code editor (cut)' });
      editor.trigger('clipboard', 'editor.action.clipboardCutAction', null);
      editor.focus();
    },
    paste: async () => {
      const text = await readClipboardText();
      if (text === null) return;
      editor.focus();
      editor.trigger('keyboard', 'type', { text });
    },
    selectAll: () => {
      editor.focus();
      editor.setSelection(editor.getModel()?.getFullModelRange() ?? new monaco.Range(1, 1, 1, 1));
    },
  });
}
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
        bracketPairsHorizontal: fromSettings.guides.bracketPairsHorizontal,
        enabled: fromSettings.minimap.enabled,
