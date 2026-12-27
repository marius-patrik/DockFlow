/**
 * Editor settings (settings.json `editor.*`) -> Monaco options.
 *
 * Pure mapping so the settings contract is unit-testable without Monaco:
 * junk/missing values resolve to the stock Dockflow defaults, which are
 * also the schema defaults in settings.json. Profiles ship their own
 * values as layout-layer data (theme-managed keys), so e.g. the VS Code
 * profile carries VS Code's editor defaults with no profile branches.
 *
 * `editor.lineHeight` / `editor.minimapMaxColumn` use 0 = automatic
 * (density preset / theme variable wins); a positive value is explicit.
 * `editor.fontFamily` empty = the theme `--font-mono` stack.
 */
export interface EditorSettingsOptions {
  fontFamily?: string;
  fontLigatures: boolean;
  lineHeight?: number;
  smoothScrolling: boolean;
  scrollBeyondLastLine: boolean;
  renderWhitespace: 'none' | 'boundary' | 'selection' | 'trailing' | 'all';
  renderControlCharacters: boolean;
  bracketPairColorization: { enabled: boolean };
  guides: {
    indentation: boolean;
    bracketPairs: boolean;
    highlightActiveIndentation: boolean | 'always';
  };
  accessibilitySupport: 'auto' | 'on' | 'off';
  screenReaderAnnounceInlineSuggestion: boolean;
  inlineSuggest: { enabled: boolean };
  mouseWheelZoom: boolean;
  fastScrollSensitivity: number;
  multiCursorModifier: 'alt' | 'ctrlCmd';
  find: {
    seedSearchStringFromSelection: 'never' | 'always' | 'selection';
    autoFindInSelection: 'never' | 'always' | 'multiline';
  };
  stickyScroll: { enabled: boolean };
  inlayHints: { enabled: 'on' | 'off' | 'onUnlessPressed' | 'offUnlessPressed' };
  codeLens: boolean;
  hover: { delay: number };
  parameterHints: { enabled: boolean };
  quickSuggestions: boolean;
  suggest: { showSnippets: boolean };
  folding: boolean;
  showFoldingControls: 'always' | 'never' | 'mouseover';
  links: boolean;
  colorDecorators: boolean;
  occurrencesHighlight: 'off' | 'singleFile' | 'multiFile';
  selectionHighlight: boolean;
  matchBrackets: 'always' | 'never' | 'near';
  formatOnType: boolean;
  formatOnPaste: boolean;
  cursorStyle: 'line' | 'block' | 'underline' | 'line-thin' | 'block-outline' | 'underline-thin';
  cursorBlinking: 'blink' | 'smooth' | 'phase' | 'expand' | 'solid';
  cursorSmoothCaretAnimation: 'on' | 'off' | 'explicit';
  unicodeHighlight: { ambiguousCharacters: boolean };
  minimap: {
    renderCharacters: boolean;
    maxColumn?: number;
    autohide: 'none' | 'mouseover' | 'scroll';
  };
}

function bool(values: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = values[key];
  return typeof value === 'boolean' ? value : fallback;
}

function choice<T extends string>(
  values: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = values[key];
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function positiveNumber(
  values: Record<string, unknown>,
  key: string,
  max: number,
): number | undefined {
  const value = values[key];
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(value, max)
    : undefined;
}

export function resolveEditorSettingsOptions(
  values: Record<string, unknown>,
): EditorSettingsOptions {
  const fontFamily = values['editor.fontFamily'];
  const hoverDelay = values['editor.hoverDelay'];
  const options: EditorSettingsOptions = {
    fontLigatures: bool(values, 'editor.fontLigatures', true),
    smoothScrolling: bool(values, 'editor.smoothScrolling', true),
    scrollBeyondLastLine: bool(values, 'editor.scrollBeyondLastLine', false),
    renderWhitespace: choice(
      values,
      'editor.renderWhitespace',
      ['none', 'boundary', 'selection', 'trailing', 'all'],
      'selection',
    ),
    renderControlCharacters: bool(values, 'editor.renderControlCharacters', false),
    bracketPairColorization: {
      enabled: bool(values, 'editor.bracketPairColorization', true),
    },
    guides: {
      indentation: bool(values, 'editor.guidesIndentation', true),
      bracketPairs: bool(values, 'editor.guidesBracketPairs', true),
      highlightActiveIndentation: (() => {
        const value = choice(
          values,
          'editor.guidesHighlightActiveIndentation',
          ['always', 'on', 'off'],
          'on',
        );
        return value === 'always' ? 'always' : value === 'on';
      })(),
    },
    accessibilitySupport: choice(
      values,
      'editor.accessibilitySupport',
      ['auto', 'on', 'off'],
      'auto',
    ),
    screenReaderAnnounceInlineSuggestion: bool(
      values,
      'editor.screenReaderAnnounceInlineSuggestion',
      true,
    ),
    inlineSuggest: { enabled: bool(values, 'editor.inlineSuggestEnabled', true) },
    mouseWheelZoom: bool(values, 'editor.mouseWheelZoom', false),
    fastScrollSensitivity: (() => {
      const value = values['editor.fastScrollSensitivity'];
      return typeof value === 'number' && Number.isFinite(value)
        ? Math.min(Math.max(value, 1), 20)
        : 5;
    })(),
    multiCursorModifier: choice(values, 'editor.multiCursorModifier', ['alt', 'ctrlCmd'], 'alt'),
    find: {
      seedSearchStringFromSelection: choice(
        values,
        'editor.findSeedSearchStringFromSelection',
        ['never', 'always', 'selection'],
        'always',
      ),
      autoFindInSelection: choice(
        values,
        'editor.findAutoFindInSelection',
        ['never', 'always', 'multiline'],
        'multiline',
      ),
    },
    stickyScroll: { enabled: bool(values, 'editor.stickyScroll', true) },
    inlayHints: {
      enabled: choice(
        values,
        'editor.inlayHints',
        ['on', 'off', 'onUnlessPressed', 'offUnlessPressed'],
        'on',
      ),
    },
    codeLens: bool(values, 'editor.codeLens', true),
    hover: {
      delay:
        typeof hoverDelay === 'number' && Number.isFinite(hoverDelay)
          ? Math.min(Math.max(Math.round(hoverDelay), 0), 2000)
          : 300,
    },
    parameterHints: { enabled: bool(values, 'editor.parameterHints', true) },
    quickSuggestions: bool(values, 'editor.quickSuggestions', true),
    suggest: { showSnippets: bool(values, 'editor.suggestShowSnippets', true) },
    folding: bool(values, 'editor.folding', true),
    showFoldingControls: choice(
      values,
      'editor.showFoldingControls',
      ['always', 'never', 'mouseover'],
      'mouseover',
    ),
    links: bool(values, 'editor.links', true),
    colorDecorators: bool(values, 'editor.colorDecorators', true),
    occurrencesHighlight: choice(
      values,
      'editor.occurrencesHighlight',
      ['off', 'singleFile', 'multiFile'],
      'singleFile',
    ),
    selectionHighlight: bool(values, 'editor.selectionHighlight', true),
    matchBrackets: choice(values, 'editor.matchBrackets', ['always', 'never', 'near'], 'always'),
    formatOnType: bool(values, 'editor.formatOnType', false),
    formatOnPaste: bool(values, 'editor.formatOnPaste', false),
    cursorStyle: choice(
      values,
      'editor.cursorStyle',
      ['line', 'block', 'underline', 'line-thin', 'block-outline', 'underline-thin'],
      'line',
    ),
    cursorBlinking: choice(
      values,
      'editor.cursorBlinking',
      ['blink', 'smooth', 'phase', 'expand', 'solid'],
      'smooth',
    ),
    cursorSmoothCaretAnimation: choice(
      values,
      'editor.cursorSmoothCaretAnimation',
      ['on', 'off', 'explicit'],
      'on',
    ),
    unicodeHighlight: {
      ambiguousCharacters: bool(values, 'editor.unicodeHighlightAmbiguous', true),
    },
    minimap: {
      renderCharacters: bool(values, 'editor.minimapRenderCharacters', false),
      autohide: choice(values, 'editor.minimapAutohide', ['none', 'mouseover', 'scroll'], 'none'),
    },
  };
  if (typeof fontFamily === 'string' && fontFamily.trim()) {
    options.fontFamily = fontFamily.trim();
  }
  const lineHeight = positiveNumber(values, 'editor.lineHeight', 3);
  if (lineHeight !== undefined) options.lineHeight = lineHeight;
  const minimapMaxColumn = positiveNumber(values, 'editor.minimapMaxColumn', 400);
  if (minimapMaxColumn !== undefined) {
    options.minimap.maxColumn = Math.round(minimapMaxColumn);
  }
  return options;
}
