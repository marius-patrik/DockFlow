/**
 * Debug colours (VS Code parity §12, PLAN 45): the debug slice of the
 * VS Code theme colour registry — debug toolbar, editor stack-frame
 * highlight, breakpoint/toolbar icons, debug console, token
 * expressions, debug view labels and the debugging status bar — plus
 * the plan for which stack-frame decoration the editor shows.
 *
 * Pure engine, no consumer yet: `debugToolBar.background` and
 * `statusBar.debuggingBackground` already resolve through
 * vscode-color-map.ts; the remaining keys need general theme vars and
 * consumers (Run and Debug view, editor decorations) before any of
 * this is visible. This module is the contract those consumers read:
 * which keys exist, what CSS var each maps to, what a theme that omits
 * a key falls back to, and which highlight/glyph a stopped session
 * paints.
 *
 * Fail-closed with named issues: an unparseable colour, an unknown
 * debug key, a fully transparent stack-frame highlight (an invisible
 * execution line) and a label pair too low-contrast to read are all
 * reported, never silently accepted. A key the theme omits resolves
 * through its named fallback chain and is listed in `missing`, so a
 * partial theme is visible as partial instead of looking complete.
 */

export type DebugColorGroup =
  | 'toolbar'
  | 'stackFrame'
  | 'exceptionWidget'
  | 'breakpointIcon'
  | 'toolbarIcon'
  | 'console'
  | 'tokenExpression'
  | 'view'
  | 'statusBar';

export interface DebugColorKeyDef {
  /** VS Code theme colour key, e.g. `debugToolBar.background`. */
  key: string;
  /** Dockflow theme var the key resolves to. */
  cssVar: string;
  group: DebugColorGroup;
  /**
   * Keys tried, in order, when the theme omits this one. May name
   * non-debug keys (e.g. `statusBar.foreground`) read straight from
   * the theme; a fallback that is itself missing or invalid is
   * skipped, never substituted with an invented colour.
   */
  fallbackKeys: readonly string[];
}

const def = (
  key: string,
  cssVar: string,
  group: DebugColorGroup,
  fallbackKeys: readonly string[] = [],
): DebugColorKeyDef => ({ key, cssVar, group, fallbackKeys });

/** Every VS Code debug colour key, grouped as the registry groups them. */
export const DEBUG_COLOR_KEYS: readonly DebugColorKeyDef[] = [
  def('debugToolBar.background', '--debug-toolbar-background', 'toolbar'),
  def('debugToolBar.border', '--debug-toolbar-border', 'toolbar', ['debugToolBar.background']),
  def(
    'editor.stackFrameHighlightBackground',
    '--editor-stack-frame-highlight-background',
    'stackFrame',
  ),
  def(
    'editor.focusedStackFrameHighlightBackground',
    '--editor-focused-stack-frame-highlight-background',
    'stackFrame',
    ['editor.stackFrameHighlightBackground'],
  ),
  def('debugExceptionWidget.background', '--debug-exception-widget-background', 'exceptionWidget', [
    'editorWidget.background',
  ]),
  def('debugExceptionWidget.border', '--debug-exception-widget-border', 'exceptionWidget', [
    'editorWidget.border',
  ]),
  def('debugIcon.breakpointForeground', '--debug-icon-breakpoint-foreground', 'breakpointIcon'),
  def(
    'debugIcon.breakpointDisabledForeground',
    '--debug-icon-breakpoint-disabled-foreground',
    'breakpointIcon',
    ['debugIcon.breakpointUnverifiedForeground'],
  ),
  def(
    'debugIcon.breakpointUnverifiedForeground',
    '--debug-icon-breakpoint-unverified-foreground',
    'breakpointIcon',
    ['debugIcon.breakpointDisabledForeground'],
  ),
  def(
    'debugIcon.breakpointCurrentStackframeForeground',
    '--debug-icon-breakpoint-current-stackframe-foreground',
    'breakpointIcon',
  ),
  def(
    'debugIcon.breakpointStackframeForeground',
    '--debug-icon-breakpoint-stackframe-foreground',
    'breakpointIcon',
    ['debugIcon.breakpointCurrentStackframeForeground'],
  ),
  def('debugIcon.startForeground', '--debug-icon-start-foreground', 'toolbarIcon'),
  def('debugIcon.pauseForeground', '--debug-icon-pause-foreground', 'toolbarIcon'),
  def('debugIcon.continueForeground', '--debug-icon-continue-foreground', 'toolbarIcon', [
    'debugIcon.startForeground',
  ]),
  def('debugIcon.stopForeground', '--debug-icon-stop-foreground', 'toolbarIcon'),
  def('debugIcon.disconnectForeground', '--debug-icon-disconnect-foreground', 'toolbarIcon', [
    'debugIcon.stopForeground',
  ]),
  def('debugIcon.restartForeground', '--debug-icon-restart-foreground', 'toolbarIcon', [
    'debugIcon.startForeground',
  ]),
  def('debugIcon.stepOverForeground', '--debug-icon-step-over-foreground', 'toolbarIcon'),
  def('debugIcon.stepIntoForeground', '--debug-icon-step-into-foreground', 'toolbarIcon', [
    'debugIcon.stepOverForeground',
  ]),
  def('debugIcon.stepOutForeground', '--debug-icon-step-out-foreground', 'toolbarIcon', [
    'debugIcon.stepOverForeground',
  ]),
  def('debugIcon.stepBackForeground', '--debug-icon-step-back-foreground', 'toolbarIcon', [
    'debugIcon.stepOverForeground',
  ]),
  def('debugConsole.infoForeground', '--debug-console-info-foreground', 'console'),
  def('debugConsole.warningForeground', '--debug-console-warning-foreground', 'console'),
  def('debugConsole.errorForeground', '--debug-console-error-foreground', 'console'),
  def('debugConsole.sourceForeground', '--debug-console-source-foreground', 'console', [
    'debugConsole.infoForeground',
  ]),
  def('debugConsoleInputIcon.foreground', '--debug-console-input-icon-foreground', 'console', [
    'debugConsole.infoForeground',
  ]),
  def('debugTokenExpression.name', '--debug-token-expression-name', 'tokenExpression'),
  def('debugTokenExpression.value', '--debug-token-expression-value', 'tokenExpression'),
  def('debugTokenExpression.string', '--debug-token-expression-string', 'tokenExpression', [
    'debugTokenExpression.value',
  ]),
  def('debugTokenExpression.boolean', '--debug-token-expression-boolean', 'tokenExpression', [
    'debugTokenExpression.value',
  ]),
  def('debugTokenExpression.number', '--debug-token-expression-number', 'tokenExpression', [
    'debugTokenExpression.value',
  ]),
  def('debugTokenExpression.error', '--debug-token-expression-error', 'tokenExpression', [
    'debugConsole.errorForeground',
  ]),
  def('debugTokenExpression.type', '--debug-token-expression-type', 'tokenExpression', [
    'debugTokenExpression.name',
  ]),
  def('debugView.exceptionLabelForeground', '--debug-view-exception-label-foreground', 'view'),
  def('debugView.exceptionLabelBackground', '--debug-view-exception-label-background', 'view'),
  def('debugView.stateLabelForeground', '--debug-view-state-label-foreground', 'view'),
  def('debugView.stateLabelBackground', '--debug-view-state-label-background', 'view'),
  def('debugView.valueChangedHighlight', '--debug-view-value-changed-highlight', 'view'),
  def('statusBar.debuggingBackground', '--statusbar-debugging-background', 'statusBar', [
    'statusBar.background',
  ]),
  def('statusBar.debuggingForeground', '--statusbar-debugging-foreground', 'statusBar', [
    'statusBar.foreground',
  ]),
  def('statusBar.debuggingBorder', '--statusbar-debugging-border', 'statusBar', [
    'statusBar.border',
  ]),
  def('commandCenter.debuggingBackground', '--command-center-debugging-background', 'statusBar', [
    'statusBar.debuggingBackground',
  ]),
];

const KEY_SET: ReadonlySet<string> = new Set(DEBUG_COLOR_KEYS.map((d) => d.key));

export interface ParsedDebugColor {
  r: number;
  g: number;
  b: number;
  /** 0–1. */
  a: number;
  /** Normalised `#rrggbb`, or `#rrggbbaa` when translucent. */
  hex: string;
}

/**
 * Parse a VS Code theme colour (`#rgb`, `#rgba`, `#rrggbb`,
 * `#rrggbbaa`); null for anything else — VS Code theme colours are
 * hex only, so named/rgb() values are refused, not guessed at.
 */
export function parseDebugColor(value: unknown): ParsedDebugColor | null {
  if (typeof value !== 'string') return null;
  const match = /^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(value.trim());
  if (!match?.[1]) return null;
  let digits = match[1].toLowerCase();
  if (digits.length <= 4) digits = [...digits].map((c) => c + c).join('');
  const channel = (at: number) => Number.parseInt(digits.slice(at, at + 2), 16);
  const r = channel(0);
  const g = channel(2);
  const b = channel(4);
  const a = digits.length === 8 ? channel(6) / 255 : 1;
  return { r, g, b, a, hex: `#${digits}` };
}

/** WCAG relative luminance of an opaque colour. */
function luminance(color: ParsedDebugColor): number {
  const linear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
}

/** WCAG contrast ratio (1–21) between two colours, alpha ignored. */
export function debugColorContrast(first: ParsedDebugColor, second: ParsedDebugColor): number {
  const [hi, lo] = [luminance(first), luminance(second)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

export interface DebugColorIssue {
  code: 'invalid-color' | 'unknown-key' | 'transparent-highlight' | 'low-contrast';
  key: string;
  message: string;
}

export interface ResolvedDebugColor {
  /** Normalised hex value. */
  value: string;
  source: 'theme' | 'fallback';
  /** The key the value actually came from. */
  sourceKey: string;
}

export interface DebugColorResolution {
  /** Resolved colour per catalogue key; unresolved keys are absent. */
  colors: Record<string, ResolvedDebugColor>;
  /** CSS var → value for every resolved key, ready to publish. */
  cssVars: Record<string, string>;
  /** Catalogue keys the theme did not set itself (fallback or absent). */
  missing: string[];
  issues: DebugColorIssue[];
}

const LABEL_PAIRS: readonly (readonly [string, string])[] = [
  ['debugView.exceptionLabelForeground', 'debugView.exceptionLabelBackground'],
  ['debugView.stateLabelForeground', 'debugView.stateLabelBackground'],
  ['statusBar.debuggingForeground', 'statusBar.debuggingBackground'],
];

/** Minimum readable contrast for a debug label pair. */
export const DEBUG_LABEL_MIN_CONTRAST = 3;

function looksLikeDebugKey(key: string): boolean {
  return (
    key.startsWith('debug') ||
    key.startsWith('statusBar.debugging') ||
    key.startsWith('commandCenter.debugging') ||
    key.includes('StackFrameHighlight')
  );
}

/**
 * Resolve a theme's colour map against the debug catalogue. Non-debug
 * theme keys are ignored (a theme has hundreds); a debug-looking key
 * that is not in the catalogue is named as unknown, because it is
 * almost certainly a typo that would otherwise do nothing silently.
 */
export function resolveDebugColors(
  themeColors: Readonly<Record<string, string | undefined>>,
): DebugColorResolution {
  const issues: DebugColorIssue[] = [];
  for (const key of Object.keys(themeColors)) {
    if (!KEY_SET.has(key) && looksLikeDebugKey(key)) {
      issues.push({
        code: 'unknown-key',
        key,
        message: `unknown debug colour key: ${key}`,
      });
    }
  }

  const readCache = new Map<string, ParsedDebugColor | null>();
  const read = (key: string): ParsedDebugColor | null => {
    const cached = readCache.get(key);
    if (cached !== undefined) return cached;
    const raw = themeColors[key];
    const parsed = raw === undefined ? null : parseDebugColor(raw);
    if (raw !== undefined && !parsed) {
      issues.push({
        code: 'invalid-color',
        key,
        message: `not a hex theme colour: ${key} = ${raw}`,
      });
    }
    readCache.set(key, parsed);
    return parsed;
  };

  const colors: Record<string, ResolvedDebugColor> = {};
  const cssVars: Record<string, string> = {};
  const missing: string[] = [];

  for (const definition of DEBUG_COLOR_KEYS) {
    const own = read(definition.key);
    if (own) {
      colors[definition.key] = {
        value: own.hex,
        source: 'theme',
        sourceKey: definition.key,
      };
    } else {
      missing.push(definition.key);
      for (const fallbackKey of definition.fallbackKeys) {
        const fallback = read(fallbackKey);
        if (fallback) {
          colors[definition.key] = {
            value: fallback.hex,
            source: 'fallback',
            sourceKey: fallbackKey,
          };
          break;
        }
      }
    }
    const resolved = colors[definition.key];
    if (resolved) cssVars[definition.cssVar] = resolved.value;

    if (definition.group === 'stackFrame' && resolved && parseDebugColor(resolved.value)?.a === 0) {
      issues.push({
        code: 'transparent-highlight',
        key: definition.key,
        message: `stack-frame highlight is fully transparent: ${definition.key}`,
      });
    }
  }

  for (const [foregroundKey, backgroundKey] of LABEL_PAIRS) {
    const foreground = colors[foregroundKey];
    const background = colors[backgroundKey];
    if (!foreground || !background) continue;
    const fg = parseDebugColor(foreground.value);
    const bg = parseDebugColor(background.value);
    if (!fg || !bg || fg.a < 1 || bg.a < 1) continue;
    const ratio = debugColorContrast(fg, bg);
    if (ratio < DEBUG_LABEL_MIN_CONTRAST) {
      issues.push({
        code: 'low-contrast',
        key: foregroundKey,
        message: `${foregroundKey} on ${backgroundKey} contrast ${ratio.toFixed(2)} < ${DEBUG_LABEL_MIN_CONTRAST}`,
      });
    }
  }

  return { colors, cssVars, missing, issues };
}

export type BreakpointIconState =
  'verified' | 'disabled' | 'unverified' | 'currentStackframe' | 'stackframe';

const BREAKPOINT_ICON_KEYS: Record<BreakpointIconState, string> = {
  verified: 'debugIcon.breakpointForeground',
  disabled: 'debugIcon.breakpointDisabledForeground',
  unverified: 'debugIcon.breakpointUnverifiedForeground',
  currentStackframe: 'debugIcon.breakpointCurrentStackframeForeground',
  stackframe: 'debugIcon.breakpointStackframeForeground',
};

export function breakpointIconColorKey(state: BreakpointIconState): string {
  return BREAKPOINT_ICON_KEYS[state];
}

export type DebugToolbarIconAction =
  | 'start'
  | 'pause'
  | 'continue'
  | 'stop'
  | 'disconnect'
  | 'restart'
  | 'stepOver'
  | 'stepInto'
  | 'stepOut'
  | 'stepBack';

const TOOLBAR_ICON_KEYS: Record<DebugToolbarIconAction, string> = {
  start: 'debugIcon.startForeground',
  pause: 'debugIcon.pauseForeground',
  continue: 'debugIcon.continueForeground',
  stop: 'debugIcon.stopForeground',
  disconnect: 'debugIcon.disconnectForeground',
  restart: 'debugIcon.restartForeground',
  stepOver: 'debugIcon.stepOverForeground',
  stepInto: 'debugIcon.stepIntoForeground',
  stepOut: 'debugIcon.stepOutForeground',
  stepBack: 'debugIcon.stepBackForeground',
};

export function debugToolbarIconColorKey(action: DebugToolbarIconAction): string {
  return TOOLBAR_ICON_KEYS[action];
}

export type DebugConsoleCategory = 'info' | 'warning' | 'error' | 'source' | 'input';

const CONSOLE_KEYS: Record<DebugConsoleCategory, string> = {
  info: 'debugConsole.infoForeground',
  warning: 'debugConsole.warningForeground',
  error: 'debugConsole.errorForeground',
  source: 'debugConsole.sourceForeground',
  input: 'debugConsoleInputIcon.foreground',
};

export function debugConsoleColorKey(category: DebugConsoleCategory): string {
  return CONSOLE_KEYS[category];
}

export type DebugTokenKind = 'name' | 'value' | 'string' | 'boolean' | 'number' | 'error' | 'type';

const TOKEN_KEYS: Record<DebugTokenKind, string> = {
  name: 'debugTokenExpression.name',
  value: 'debugTokenExpression.value',
  string: 'debugTokenExpression.string',
  boolean: 'debugTokenExpression.boolean',
  number: 'debugTokenExpression.number',
  error: 'debugTokenExpression.error',
  type: 'debugTokenExpression.type',
};

export function debugTokenColorKey(kind: DebugTokenKind): string {
  return TOKEN_KEYS[kind];
}

export interface StackFrameLocation {
  source: string;
  /** 1-based line, as adapters report it. */
  line: number;
  column?: number | undefined;
}

export type DebugExecutionState = 'starting' | 'running' | 'stopped' | 'terminated';

export interface StackFrameDecoration {
  kind: 'top' | 'focused';
  source: string;
  line: number;
  column?: number | undefined;
  /** Whole-line highlight colour key. */
  highlightKey: string;
  /** Gutter glyph colour key; the execution arrow wins over a breakpoint dot. */
  glyphKey: string;
  /** A breakpoint also sits on this line; the glyph still shows execution. */
  breakpointAlsoHere: boolean;
}

export interface StackFrameDecorationPlan {
  decorations: StackFrameDecoration[];
  /** Why nothing is painted, when the session is not stopped. */
  reason?: 'not-stopped' | undefined;
  issues: { code: 'invalid-frame'; message: string }[];
}

/**
 * Which execution decorations a session paints, VS Code style: only a
 * stopped session paints anything; the top frame gets the stack-frame
 * highlight and current-stackframe glyph; a focused (selected) frame
 * that is not the top gets the focused highlight and stackframe
 * glyph; focusing the top frame itself paints one decoration, not
 * two stacked. A frame with no source or a non-positive line is
 * refused by name instead of painting at a guessed location.
 */
export function planStackFrameDecorations(input: {
  state: DebugExecutionState;
  topFrame?: StackFrameLocation | undefined;
  focusedFrame?: StackFrameLocation | undefined;
  /** `source:line` of enabled breakpoints, for glyph precedence. */
  breakpointLocations?: readonly string[] | undefined;
}): StackFrameDecorationPlan {
  if (input.state !== 'stopped') {
    return { decorations: [], reason: 'not-stopped', issues: [] };
  }
  const issues: StackFrameDecorationPlan['issues'] = [];
  const decorations: StackFrameDecoration[] = [];
  const breakpoints = new Set(input.breakpointLocations ?? []);

  const add = (kind: StackFrameDecoration['kind'], frame: StackFrameLocation | undefined) => {
    if (!frame) return;
    if (!frame.source.trim() || !Number.isInteger(frame.line) || frame.line < 1) {
      issues.push({
        code: 'invalid-frame',
        message: `${kind} frame has no usable location: ${frame.source}:${frame.line}`,
      });
      return;
    }
    decorations.push({
      kind,
      source: frame.source,
      line: frame.line,
      ...(frame.column !== undefined ? { column: frame.column } : {}),
      highlightKey:
        kind === 'top'
          ? 'editor.stackFrameHighlightBackground'
          : 'editor.focusedStackFrameHighlightBackground',
      glyphKey: breakpointIconColorKey(kind === 'top' ? 'currentStackframe' : 'stackframe'),
      breakpointAlsoHere: breakpoints.has(`${frame.source}:${frame.line}`),
    });
  };

  add('top', input.topFrame);
  const focused = input.focusedFrame;
  const top = input.topFrame;
  const focusedIsTop =
    focused !== undefined &&
    top !== undefined &&
    focused.source === top.source &&
    focused.line === top.line;
  if (!focusedIsTop) add('focused', focused);

  return { decorations, issues };
}
