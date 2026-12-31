/**
 * Debug settings behaviour (VS Code parity §12/§15, PLAN 45): the
 * `debug.*` settings catalogue and what each value actually does —
 * which editors save before a session starts, whether the Run and
 * Debug view / Debug Console open on session start or on break, what
 * a failing pre-launch task does, whether breakpoints may be placed
 * in files with no debugger, and what happens when a session ends.
 * Pure engine; reading the settings store and performing the plans
 * (saving, revealing views, focusing the window) remain with the
 * caller.
 *
 * Junk-tolerant at the boundary, fail-closed in effect: an unknown
 * key, a wrong-typed value or an out-of-catalogue enum is reported
 * by name and dropped, so the next layer down (or the VS Code
 * default) stands — a typo in settings.json never silently changes
 * debug behaviour. Layers resolve folder > workspace > remote >
 * user > default, and every effective value keeps its provenance.
 */

export type DebugSettingScope = 'default' | 'user' | 'remote' | 'workspace' | 'folder';

export type DebugSettingValue = boolean | number | string;

export interface DebugSettingSpec {
  key: string;
  type: 'boolean' | 'number' | 'string' | 'enum';
  defaultValue: DebugSettingValue;
  /** Enum members, in VS Code's documented order. */
  allowed?: readonly string[] | undefined;
  /** Inclusive numeric bounds; out-of-range values are refused. */
  min?: number | undefined;
  max?: number | undefined;
  description: string;
}

/** The `debug.*` catalogue this engine gives behaviour to. */
export const DEBUG_SETTING_SPECS: readonly DebugSettingSpec[] = [
  {
    key: 'debug.allowBreakpointsEverywhere',
    type: 'boolean',
    defaultValue: false,
    description: 'Allow setting breakpoints in any file, even without a debugger for it.',
  },
  {
    key: 'debug.openDebug',
    type: 'enum',
    defaultValue: 'openOnDebugBreak',
    allowed: ['never', 'openOnSessionStart', 'openOnFirstSessionStart', 'openOnDebugBreak'],
    description: 'When the Run and Debug view opens automatically.',
  },
  {
    key: 'debug.internalConsoleOptions',
    type: 'enum',
    defaultValue: 'openOnFirstSessionStart',
    allowed: ['neverOpen', 'openOnSessionStart', 'openOnFirstSessionStart'],
    description: 'When the Debug Console opens automatically.',
  },
  {
    key: 'debug.focusWindowOnBreak',
    type: 'boolean',
    defaultValue: true,
    description: 'Bring the window to the front when the debugger breaks.',
  },
  {
    key: 'debug.onTaskErrors',
    type: 'enum',
    defaultValue: 'prompt',
    allowed: ['prompt', 'abort', 'debugAnyway'],
    description: 'What happens when a pre-launch task reports errors.',
  },
  {
    key: 'debug.showInStatusBar',
    type: 'enum',
    defaultValue: 'always',
    allowed: ['never', 'always', 'onFirstSessionStart'],
    description: 'When the debug status bar item is shown.',
  },
  {
    key: 'debug.saveBeforeStart',
    type: 'enum',
    defaultValue: 'allEditorsInActiveGroup',
    allowed: ['allEditorsInActiveGroup', 'nonUntitledEditorsInActiveGroup', 'none'],
    description: 'Which dirty editors are saved before a debug session starts.',
  },
  {
    key: 'debug.toolBarLocation',
    type: 'enum',
    defaultValue: 'floating',
    allowed: ['floating', 'docked', 'hidden', 'commandCenter'],
    description: 'Where the debug toolbar is shown.',
  },
  {
    key: 'debug.showBreakpointsInOverviewRuler',
    type: 'boolean',
    defaultValue: false,
    description: 'Show breakpoints in the editor overview ruler.',
  },
  {
    key: 'debug.enableAllHovers',
    type: 'boolean',
    defaultValue: true,
    description: 'Show debug hover values in every editor, not just the active one.',
  },
  {
    key: 'debug.showSubSessionsInToolBar',
    type: 'boolean',
    defaultValue: false,
    description: 'Show sub-sessions in the debug toolbar session picker.',
  },
  {
    key: 'debug.openExplorerOnEnd',
    type: 'boolean',
    defaultValue: false,
    description: 'Open the Explorer view when a debug session ends.',
  },
  {
    key: 'debug.closeReadonlyTabsOnEnd',
    type: 'boolean',
    defaultValue: false,
    description: 'Close read-only tabs opened by the debugger when the session ends.',
  },
  {
    key: 'debug.confirmOnExit',
    type: 'enum',
    defaultValue: 'never',
    allowed: ['never', 'always'],
    description: 'Confirm before exiting while a debug session is running.',
  },
  {
    key: 'debug.hideSlowPreLaunchWarning',
    type: 'boolean',
    defaultValue: false,
    description: 'Hide the warning when a pre-launch task takes a long time.',
  },
  {
    key: 'debug.terminal.clearBeforeReusing',
    type: 'boolean',
    defaultValue: false,
    description: 'Clear the debug terminal before reusing it for a new session.',
  },
  {
    key: 'debug.console.fontFamily',
    type: 'string',
    defaultValue: '',
    description: 'Debug Console font family; empty inherits the editor font.',
  },
  {
    key: 'debug.console.fontSize',
    type: 'number',
    defaultValue: 14,
    min: 0,
    max: 100,
    description: 'Debug Console font size in pixels; 0 inherits the editor font size.',
  },
  {
    key: 'debug.console.lineHeight',
    type: 'number',
    defaultValue: 0,
    min: 0,
    max: 10,
    description: 'Debug Console line height as a multiple of font size; 0 is automatic.',
  },
  {
    key: 'debug.console.wordWrap',
    type: 'boolean',
    defaultValue: true,
    description: 'Wrap long lines in the Debug Console.',
  },
  {
    key: 'debug.console.historySuggestions',
    type: 'boolean',
    defaultValue: true,
    description: 'Suggest previous REPL input in the Debug Console.',
  },
  {
    key: 'debug.console.collapseIdenticalLines',
    type: 'boolean',
    defaultValue: true,
    description: 'Collapse identical consecutive Debug Console lines with a count.',
  },
  {
    key: 'debug.disassemblyView.showSourceCode',
    type: 'boolean',
    defaultValue: true,
    description: 'Show source lines interleaved in the disassembly view.',
  },
  {
    key: 'debug.breakpointsView.presentation',
    type: 'enum',
    defaultValue: 'list',
    allowed: ['list', 'tree'],
    description: 'Whether the Breakpoints view is a flat list or grouped by file.',
  },
];

const SPEC_BY_KEY = new Map(DEBUG_SETTING_SPECS.map((spec) => [spec.key, spec]));

export function debugSettingSpec(key: string): DebugSettingSpec | undefined {
  return SPEC_BY_KEY.get(key);
}

/** Catalogue self-check: unique keys, defaults inside their own rules. */
export function validateDebugSettingCatalogue(
  specs: readonly DebugSettingSpec[] = DEBUG_SETTING_SPECS,
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const spec of specs) {
    if (seen.has(spec.key)) problems.push(`duplicate key ${spec.key}`);
    seen.add(spec.key);
    if (!spec.key.startsWith('debug.')) problems.push(`key ${spec.key} is not a debug.* key`);
    if (spec.type === 'enum') {
      if (!spec.allowed?.length) problems.push(`enum ${spec.key} has no allowed values`);
      else if (!spec.allowed.includes(String(spec.defaultValue))) {
        problems.push(`default of ${spec.key} is not an allowed value`);
      }
    }
    if (spec.type === 'number' && typeof spec.defaultValue === 'number') {
      if (spec.min !== undefined && spec.defaultValue < spec.min) {
        problems.push(`default of ${spec.key} is below its minimum`);
      }
      if (spec.max !== undefined && spec.defaultValue > spec.max) {
        problems.push(`default of ${spec.key} is above its maximum`);
      }
    }
  }
  return problems;
}

export interface DebugSettingIssue {
  code: 'unknown-setting' | 'invalid-type' | 'invalid-value' | 'out-of-range';
  key: string;
  scope: DebugSettingScope;
  message: string;
}

export interface DebugSettingLayer {
  scope: Exclude<DebugSettingScope, 'default'>;
  values: Record<string, unknown>;
}

export interface ResolvedDebugSettings {
  /** Effective value per catalogue key. */
  values: Record<string, DebugSettingValue>;
  /** Which layer each effective value came from. */
  provenance: Record<string, DebugSettingScope>;
  issues: DebugSettingIssue[];
}

const SCOPE_ORDER: readonly DebugSettingScope[] = [
  'default',
  'user',
  'remote',
  'workspace',
  'folder',
];

function checkValue(
  spec: DebugSettingSpec,
  raw: unknown,
): { ok: true; value: DebugSettingValue } | { ok: false; code: DebugSettingIssue['code'] } {
  switch (spec.type) {
    case 'boolean':
      return typeof raw === 'boolean'
        ? { ok: true, value: raw }
        : { ok: false, code: 'invalid-type' };
    case 'string':
      return typeof raw === 'string'
        ? { ok: true, value: raw }
        : { ok: false, code: 'invalid-type' };
    case 'enum':
      if (typeof raw !== 'string') return { ok: false, code: 'invalid-type' };
      return spec.allowed?.includes(raw)
        ? { ok: true, value: raw }
        : { ok: false, code: 'invalid-value' };
    case 'number': {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) {
        return { ok: false, code: 'invalid-type' };
      }
      if (
        (spec.min !== undefined && raw < spec.min) ||
        (spec.max !== undefined && raw > spec.max)
      ) {
        return { ok: false, code: 'out-of-range' };
      }
      return { ok: true, value: raw };
    }
  }
}

/**
 * Resolve layered `debug.*` settings. Layers may arrive in any order;
 * folder wins over workspace over remote over user over default.
 * Invalid entries are named in `issues` and dropped, never applied.
 */
export function resolveDebugSettings(layers: readonly DebugSettingLayer[]): ResolvedDebugSettings {
  const values: Record<string, DebugSettingValue> = {};
  const provenance: Record<string, DebugSettingScope> = {};
  for (const spec of DEBUG_SETTING_SPECS) {
    values[spec.key] = spec.defaultValue;
    provenance[spec.key] = 'default';
  }
  const issues: DebugSettingIssue[] = [];
  const ordered = [...layers].sort(
    (a, b) => SCOPE_ORDER.indexOf(a.scope) - SCOPE_ORDER.indexOf(b.scope),
  );
  for (const layer of ordered) {
    for (const [key, raw] of Object.entries(layer.values)) {
      if (raw === undefined) continue;
      const spec = SPEC_BY_KEY.get(key);
      if (!spec) {
        if (key.startsWith('debug.')) {
          issues.push({
            code: 'unknown-setting',
            key,
            scope: layer.scope,
            message: `${key} is not a known debug setting; ignored`,
          });
        }
        continue;
      }
      const checked = checkValue(spec, raw);
      if (!checked.ok) {
        issues.push({
          code: checked.code,
          key,
          scope: layer.scope,
          message: `${key} in ${layer.scope} settings is not a valid value; lower layer stands`,
        });
        continue;
      }
      values[key] = checked.value;
      provenance[key] = layer.scope;
    }
  }
  return { values, provenance, issues };
}

function bool(settings: ResolvedDebugSettings, key: string): boolean {
  return settings.values[key] === true;
}

function text(settings: ResolvedDebugSettings, key: string): string {
  const value = settings.values[key];
  return typeof value === 'string' ? value : '';
}

export interface DirtyEditor {
  id: string;
  untitled: boolean;
  inActiveGroup: boolean;
}

export interface DebugStartPlan {
  /** Dirty editor ids to save before the adapter starts. */
  saveEditorIds: string[];
  openDebugView: boolean;
  openDebugConsole: boolean;
  clearTerminalBeforeReuse: boolean;
  showInStatusBar: boolean;
  toolBarLocation: string;
  warnOnSlowPreLaunch: boolean;
}

/** What starting a session does, given the resolved settings. */
export function planDebugStart(
  settings: ResolvedDebugSettings,
  context: { isFirstSession: boolean; dirtyEditors: readonly DirtyEditor[] },
): DebugStartPlan {
  const saveMode = text(settings, 'debug.saveBeforeStart');
  const saveEditorIds = context.dirtyEditors
    .filter((editor) => editor.inActiveGroup)
    .filter((editor) => saveMode !== 'none')
    .filter((editor) => saveMode !== 'nonUntitledEditorsInActiveGroup' || !editor.untitled)
    .map((editor) => editor.id);
  const openDebug = text(settings, 'debug.openDebug');
  const consoleOptions = text(settings, 'debug.internalConsoleOptions');
  const statusBar = text(settings, 'debug.showInStatusBar');
  return {
    saveEditorIds,
    openDebugView:
      openDebug === 'openOnSessionStart' ||
      (openDebug === 'openOnFirstSessionStart' && context.isFirstSession),
    openDebugConsole:
      consoleOptions === 'openOnSessionStart' ||
      (consoleOptions === 'openOnFirstSessionStart' && context.isFirstSession),
    clearTerminalBeforeReuse: bool(settings, 'debug.terminal.clearBeforeReusing'),
    showInStatusBar:
      statusBar === 'always' || (statusBar === 'onFirstSessionStart' && context.isFirstSession),
    toolBarLocation: text(settings, 'debug.toolBarLocation'),
    warnOnSlowPreLaunch: !bool(settings, 'debug.hideSlowPreLaunchWarning'),
  };
}

export interface DebugBreakPlan {
  openDebugView: boolean;
  focusWindow: boolean;
  showBreakpointsInOverviewRuler: boolean;
}

/** What a break (breakpoint, exception, pause) does to the workbench. */
export function planDebugBreak(settings: ResolvedDebugSettings): DebugBreakPlan {
  return {
    openDebugView: text(settings, 'debug.openDebug') === 'openOnDebugBreak',
    focusWindow: bool(settings, 'debug.focusWindowOnBreak'),
    showBreakpointsInOverviewRuler: bool(settings, 'debug.showBreakpointsInOverviewRuler'),
  };
}

export type TaskErrorDecision =
  | { action: 'prompt'; needsUserChoice: true }
  | { action: 'abort' | 'debugAnyway'; needsUserChoice: false };

/**
 * A pre-launch task reported errors. With `prompt` the caller must ask
 * (Debug Anyway / Abort); a supplied choice resolves it immediately.
 */
export function decideOnTaskErrors(
  settings: ResolvedDebugSettings,
  userChoice?: 'abort' | 'debugAnyway' | undefined,
): TaskErrorDecision {
  const mode = text(settings, 'debug.onTaskErrors');
  if (mode === 'abort' || mode === 'debugAnyway') {
    return { action: mode, needsUserChoice: false };
  }
  if (userChoice) return { action: userChoice, needsUserChoice: false };
  return { action: 'prompt', needsUserChoice: true };
}

export interface DebugEndPlan {
  openExplorer: boolean;
  /** Read-only editor ids to close; empty unless the setting is on. */
  closeEditorIds: string[];
}

/** What ending the last session does to the workbench. */
export function planDebugEnd(
  settings: ResolvedDebugSettings,
  context: { readonlyEditorIds: readonly string[] },
): DebugEndPlan {
  return {
    openExplorer: bool(settings, 'debug.openExplorerOnEnd'),
    closeEditorIds: bool(settings, 'debug.closeReadonlyTabsOnEnd')
      ? [...context.readonlyEditorIds]
      : [],
  };
}

/** Whether exiting now needs confirmation while a session runs. */
export function confirmExitWhileDebugging(
  settings: ResolvedDebugSettings,
  sessionRunning: boolean,
): boolean {
  return sessionRunning && text(settings, 'debug.confirmOnExit') === 'always';
}

/**
 * Whether a breakpoint may be placed in a file. Without a debugger
 * for the file's language VS Code refuses, unless
 * `debug.allowBreakpointsEverywhere` is on.
 */
export function canPlaceBreakpoint(
  settings: ResolvedDebugSettings,
  context: { languageHasDebugger: boolean },
): { allowed: boolean; reason?: string | undefined } {
  if (context.languageHasDebugger || bool(settings, 'debug.allowBreakpointsEverywhere')) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason:
      'no debugger is registered for this file type; enable debug.allowBreakpointsEverywhere to place breakpoints anyway',
  };
}

export interface DebugConsolePresentation {
  fontFamily: string;
  fontSize: number;
  /** Line height in pixels, resolved from the multiple (0 = 1.4×). */
  lineHeightPx: number;
  wordWrap: boolean;
  historySuggestions: boolean;
  collapseIdenticalLines: boolean;
}

/** Debug Console presentation, inheriting editor font where unset. */
export function debugConsolePresentation(
  settings: ResolvedDebugSettings,
  editor: { fontFamily: string; fontSize: number },
): DebugConsolePresentation {
  const configuredFamily = text(settings, 'debug.console.fontFamily').trim();
  const configuredSize = settings.values['debug.console.fontSize'];
  const fontSize =
    typeof configuredSize === 'number' && configuredSize > 0 ? configuredSize : editor.fontSize;
  const configuredLineHeight = settings.values['debug.console.lineHeight'];
  const multiple =
    typeof configuredLineHeight === 'number' && configuredLineHeight > 0
      ? configuredLineHeight
      : 1.4;
  return {
    fontFamily: configuredFamily || editor.fontFamily,
    fontSize,
    lineHeightPx: Math.round(fontSize * multiple * 100) / 100,
    wordWrap: bool(settings, 'debug.console.wordWrap'),
    historySuggestions: bool(settings, 'debug.console.historySuggestions'),
    collapseIdenticalLines: bool(settings, 'debug.console.collapseIdenticalLines'),
  };
}
