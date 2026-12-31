/**
 * Inline values + hover evaluation (VS Code parity §12, PLAN 45): the
 * model behind showing variable values at the ends of editor lines
 * while stopped, and evaluating the expression under the cursor on
 * hover. Pure, shared client/server; rendering decorations, sending
 * the DAP `evaluate` request and collecting scopes/occurrences from
 * the adapter and editor remain with their own engines.
 *
 * Fail-closed with named issues: values are planned only while the
 * session is stopped (and, in `auto`, only when the adapter declares
 * support), occurrences of variables that are not in scope are
 * skipped and counted rather than guessed, and a hover over a
 * keyword, a string literal or empty space is refused by name —
 * never evaluated as something it is not. Every function returns new
 * objects; inputs are not mutated.
 */

/** VS Code `debug.inlineValues`: stock `auto`. */
export type InlineValuesMode = 'auto' | 'on' | 'off';

export interface InlineValuesSettings {
  mode: InlineValuesMode;
  /** Hover evaluation while stopped (VS Code shows it by default). */
  hoverEnabled: boolean;
  /** Most `name = value` entries rendered on one line. */
  maxPerLine: number;
  /** Longest rendered value before truncation with an ellipsis. */
  maxValueLength: number;
}

export const DEFAULT_INLINE_VALUES_SETTINGS: InlineValuesSettings = {
  mode: 'auto',
  hoverEnabled: true,
  maxPerLine: 4,
  maxValueLength: 48,
};

const MIN_PER_LINE = 1;
const MAX_PER_LINE = 12;
const MIN_VALUE_LENGTH = 8;
const MAX_VALUE_LENGTH = 256;

export type InlineValuesIssueCode =
  | 'invalid-settings'
  | 'invalid-mode'
  | 'duplicate-variable'
  | 'invalid-variable'
  | 'invalid-occurrence'
  | 'not-stopped'
  | 'adapter-unsupported'
  | 'hover-disabled'
  | 'no-frame'
  | 'no-expression'
  | 'keyword-expression'
  | 'in-string';

export interface InlineValuesIssue {
  code: InlineValuesIssueCode;
  message: string;
}

function issue(code: InlineValuesIssueCode, message: string): InlineValuesIssue {
  return { code, message };
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

/** Junk-tolerant restore of persisted settings; never half-applied. */
export function sanitizeInlineValuesSettings(raw: unknown): {
  settings: InlineValuesSettings;
  issues: InlineValuesIssue[];
} {
  const settings = { ...DEFAULT_INLINE_VALUES_SETTINGS };
  if (raw === null || raw === undefined) return { settings, issues: [] };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      settings,
      issues: [
        issue(
          'invalid-settings',
          'Inline values settings were not an object; stock settings restored.',
        ),
      ],
    };
  }
  const issues: InlineValuesIssue[] = [];
  const record = raw as Record<string, unknown>;
  if (record.mode !== undefined) {
    if (record.mode === 'auto' || record.mode === 'on' || record.mode === 'off') {
      settings.mode = record.mode;
    } else {
      issues.push(
        issue(
          'invalid-mode',
          `Unknown debug.inlineValues mode ${JSON.stringify(record.mode)}; stock "auto" restored.`,
        ),
      );
    }
  }
  if (typeof record.hoverEnabled === 'boolean') settings.hoverEnabled = record.hoverEnabled;
  if (typeof record.maxPerLine === 'number' && Number.isFinite(record.maxPerLine)) {
    settings.maxPerLine = clampInt(record.maxPerLine, MIN_PER_LINE, MAX_PER_LINE);
  }
  if (typeof record.maxValueLength === 'number' && Number.isFinite(record.maxValueLength)) {
    settings.maxValueLength = clampInt(record.maxValueLength, MIN_VALUE_LENGTH, MAX_VALUE_LENGTH);
  }
  return { settings, issues };
}

export interface InlineValuesGate {
  enabled: boolean;
  /** Why, in one named reason; `enabled` only when actually on. */
  reason: 'enabled' | 'mode-off' | 'not-stopped' | 'adapter-unsupported';
}

/**
 * Whether inline values may show at all. `off` never shows, nothing
 * shows while running, `auto` additionally needs the adapter to
 * declare support, and `on` forces display while stopped regardless.
 */
export function inlineValuesGate(
  mode: InlineValuesMode,
  session: { stopped: boolean; adapterSupportsInlineValues?: boolean | undefined },
): InlineValuesGate {
  if (mode === 'off') return { enabled: false, reason: 'mode-off' };
  if (!session.stopped) return { enabled: false, reason: 'not-stopped' };
  if (mode === 'auto' && session.adapterSupportsInlineValues !== true) {
    return { enabled: false, reason: 'adapter-unsupported' };
  }
  return { enabled: true, reason: 'enabled' };
}

/** A variable in the stopped frame's scope, as the adapter reports it. */
export interface InlineVariable {
  name: string;
  value: string;
  type?: string | undefined;
}

/** One textual use of a name in the editor, 1-based line/column. */
export interface InlineOccurrence {
  line: number;
  column: number;
  name: string;
}

export interface InlineValueEntry {
  name: string;
  displayValue: string;
  truncated: boolean;
}

export interface InlineValueDecoration {
  line: number;
  entries: InlineValueEntry[];
  /** Entries dropped by the per-line cap on this line. */
  overflow: number;
  /** Rendered end-of-line text, e.g. `count = 3, total = 9, +2 more`. */
  text: string;
}

export interface InlineValuesPlan {
  gate: InlineValuesGate;
  decorations: InlineValueDecoration[];
  /** Occurrences whose name is not in scope; skipped, never guessed. */
  skippedUnknown: number;
  /** Occurrences below the stopped line; not executed yet, skipped. */
  skippedBelowFrame: number;
  issues: InlineValuesIssue[];
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Collapse a raw adapter value to one line and cap its length. */
export function formatInlineValue(
  value: string,
  maxLength: number,
): { displayValue: string; truncated: boolean } {
  const cap = clampInt(maxLength, MIN_VALUE_LENGTH, MAX_VALUE_LENGTH);
  const collapsed = value.replace(/\s+/g, ' ').trim();
  const shown = collapsed === '' ? '""' : collapsed;
  if (shown.length <= cap) return { displayValue: shown, truncated: false };
  return { displayValue: `${shown.slice(0, cap - 1)}…`, truncated: true };
}

/**
 * Plan the end-of-line decorations for the stopped frame: only lines
 * up to the frame line have executed, each name shows once per line
 * in first-occurrence order, and the per-line cap reports its
 * overflow instead of silently dropping values.
 */
export function planInlineValues(input: {
  settings?: Partial<InlineValuesSettings> | undefined;
  stopped: boolean;
  adapterSupportsInlineValues?: boolean | undefined;
  /** 1-based line execution is stopped on. */
  frameLine: number;
  variables: readonly InlineVariable[];
  occurrences: readonly InlineOccurrence[];
}): InlineValuesPlan {
  const settings: InlineValuesSettings = {
    ...DEFAULT_INLINE_VALUES_SETTINGS,
    ...input.settings,
    maxPerLine: clampInt(
      input.settings?.maxPerLine ?? DEFAULT_INLINE_VALUES_SETTINGS.maxPerLine,
      MIN_PER_LINE,
      MAX_PER_LINE,
    ),
    maxValueLength: clampInt(
      input.settings?.maxValueLength ?? DEFAULT_INLINE_VALUES_SETTINGS.maxValueLength,
      MIN_VALUE_LENGTH,
      MAX_VALUE_LENGTH,
    ),
  };
  const gate = inlineValuesGate(settings.mode, input);
  const empty: InlineValuesPlan = {
    gate,
    decorations: [],
    skippedUnknown: 0,
    skippedBelowFrame: 0,
    issues: [],
  };
  if (!gate.enabled) return empty;
  if (!Number.isInteger(input.frameLine) || input.frameLine < 1) {
    return {
      ...empty,
      issues: [
        issue(
          'invalid-occurrence',
          `Frame line ${input.frameLine} is not a 1-based line; no inline values planned.`,
        ),
      ],
    };
  }

  const issues: InlineValuesIssue[] = [];
  const byName = new Map<string, InlineVariable>();
  for (const variable of input.variables) {
    if (!IDENTIFIER.test(variable.name) || typeof variable.value !== 'string') {
      issues.push(
        issue(
          'invalid-variable',
          `Variable ${JSON.stringify(variable.name)} has no usable name/value; skipped.`,
        ),
      );
      continue;
    }
    if (byName.has(variable.name)) {
      issues.push(
        issue(
          'duplicate-variable',
          `Variable "${variable.name}" reported twice in scope; first value kept.`,
        ),
      );
      continue;
    }
    byName.set(variable.name, variable);
  }

  let skippedUnknown = 0;
  let skippedBelowFrame = 0;
  const perLine = new Map<number, InlineOccurrence[]>();
  for (const occurrence of input.occurrences) {
    if (
      !Number.isInteger(occurrence.line) ||
      occurrence.line < 1 ||
      !Number.isInteger(occurrence.column) ||
      occurrence.column < 1 ||
      !IDENTIFIER.test(occurrence.name)
    ) {
      issues.push(
        issue(
          'invalid-occurrence',
          `Occurrence of ${JSON.stringify(occurrence.name)} at ${occurrence.line}:${occurrence.column} is not a 1-based identifier use; skipped.`,
        ),
      );
      continue;
    }
    if (occurrence.line > input.frameLine) {
      skippedBelowFrame += 1;
      continue;
    }
    if (!byName.has(occurrence.name)) {
      skippedUnknown += 1;
      continue;
    }
    const list = perLine.get(occurrence.line) ?? [];
    list.push(occurrence);
    perLine.set(occurrence.line, list);
  }

  const decorations: InlineValueDecoration[] = [];
  for (const line of [...perLine.keys()].sort((a, b) => a - b)) {
    const ordered = [...(perLine.get(line) ?? [])].sort((a, b) => a.column - b.column);
    const seen = new Set<string>();
    const entries: InlineValueEntry[] = [];
    let overflow = 0;
    for (const occurrence of ordered) {
      if (seen.has(occurrence.name)) continue;
      seen.add(occurrence.name);
      if (entries.length >= settings.maxPerLine) {
        overflow += 1;
        continue;
      }
      const variable = byName.get(occurrence.name);
      if (!variable) continue;
      const formatted = formatInlineValue(variable.value, settings.maxValueLength);
      entries.push({ name: occurrence.name, ...formatted });
    }
    if (entries.length === 0) continue;
    const parts = entries.map((entry) => `${entry.name} = ${entry.displayValue}`);
    if (overflow > 0) parts.push(`+${overflow} more`);
    decorations.push({ line, entries, overflow, text: parts.join(', ') });
  }
  return { gate, decorations, skippedUnknown, skippedBelowFrame, issues };
}

const KEYWORDS = new Set([
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'let',
  'new',
  'null',
  'of',
  'return',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
  'yield',
]);

export interface HoverExpression {
  expression: string;
  /** 1-based inclusive start, exclusive end column in the line. */
  startColumn: number;
  endColumn: number;
}

export type HoverExpressionResult =
  { ok: true; hover: HoverExpression } | { ok: false; issue: InlineValuesIssue };

function isIdentifierChar(char: string): boolean {
  return /[A-Za-z0-9_$]/.test(char);
}

/**
 * The expression under a 1-based column: an identifier plus its member
 * chain (`user.profile.name`), refused by name over keywords, string
 * literals, numbers and whitespace. `this` is a real debug value and
 * stays evaluable despite being a keyword.
 */
export function extractHoverExpression(lineText: string, column: number): HoverExpressionResult {
  const index = column - 1;
  const char = lineText[index];
  if (!Number.isInteger(column) || char === undefined || !isIdentifierChar(char)) {
    return {
      ok: false,
      issue: issue('no-expression', 'No identifier under the cursor; nothing to evaluate.'),
    };
  }
  // Refuse inside a single/double/backtick string on this line.
  let quote: string | null = null;
  for (let i = 0; i < index; i += 1) {
    const current = lineText[i] ?? '';
    if (quote === null && (current === "'" || current === '"' || current === '`')) quote = current;
    else if (quote === current && lineText[i - 1] !== '\\') quote = null;
  }
  if (quote !== null) {
    return {
      ok: false,
      issue: issue('in-string', 'Cursor is inside a string literal; hover evaluation refused.'),
    };
  }
  let start = index;
  while (
    start > 0 &&
    (isIdentifierChar(lineText[start - 1] ?? '') || lineText[start - 1] === '.')
  ) {
    start -= 1;
  }
  let end = index + 1;
  while (
    end < lineText.length &&
    (isIdentifierChar(lineText[end] ?? '') || lineText[end] === '.')
  ) {
    end += 1;
  }
  // Trim chain edges: a leading/trailing dot is not part of the value.
  while (lineText[start] === '.') start += 1;
  while (end > start && lineText[end - 1] === '.') end -= 1;
  const expression = lineText.slice(start, end);
  const root = expression.split('.')[0] ?? '';
  if (!IDENTIFIER.test(root)) {
    return {
      ok: false,
      issue: issue(
        'no-expression',
        `"${expression}" does not start with an identifier; nothing to evaluate.`,
      ),
    };
  }
  if (root !== 'this' && KEYWORDS.has(root) && expression === root) {
    return {
      ok: false,
      issue: issue(
        'keyword-expression',
        `"${root}" is a keyword, not a value; hover evaluation refused.`,
      ),
    };
  }
  if (expression.includes('..')) {
    return {
      ok: false,
      issue: issue('no-expression', `"${expression}" is not a member chain; nothing to evaluate.`),
    };
  }
  return { ok: true, hover: { expression, startColumn: start + 1, endColumn: end + 1 } };
}

export interface HoverEvaluationPlan {
  /** DAP `evaluate` arguments, or null when refused by name. */
  request: { expression: string; frameId: number; context: 'hover' } | null;
  hover: HoverExpression | null;
  issues: InlineValuesIssue[];
}

/** Plan a hover evaluate: stopped session, real frame, real expression. */
export function planHoverEvaluation(input: {
  settings?: Partial<InlineValuesSettings> | undefined;
  stopped: boolean;
  frameId?: number | null | undefined;
  lineText: string;
  column: number;
}): HoverEvaluationPlan {
  const hoverEnabled = input.settings?.hoverEnabled ?? DEFAULT_INLINE_VALUES_SETTINGS.hoverEnabled;
  if (!hoverEnabled) {
    return {
      request: null,
      hover: null,
      issues: [issue('hover-disabled', 'Hover evaluation is disabled in settings.')],
    };
  }
  if (!input.stopped) {
    return {
      request: null,
      hover: null,
      issues: [issue('not-stopped', 'Session is not stopped; hover evaluation refused.')],
    };
  }
  if (input.frameId === null || input.frameId === undefined || !Number.isInteger(input.frameId)) {
    return {
      request: null,
      hover: null,
      issues: [issue('no-frame', 'No stack frame selected; hover evaluation refused.')],
    };
  }
  const extracted = extractHoverExpression(input.lineText, input.column);
  if (!extracted.ok) return { request: null, hover: null, issues: [extracted.issue] };
  return {
    request: { expression: extracted.hover.expression, frameId: input.frameId, context: 'hover' },
    hover: extracted.hover,
    issues: [],
  };
}

export interface HoverCacheEntry {
  sessionId: string;
  frameId: number;
  expression: string;
  value: string;
  type?: string | undefined;
}

/**
 * Hover results are only valid for the exact session+frame that
 * produced them; stepping to a new frame invalidates the whole cache
 * rather than showing a stale value.
 */
export interface HoverCache {
  sessionId: string | null;
  frameId: number | null;
  entries: HoverCacheEntry[];
}

export function emptyHoverCache(): HoverCache {
  return { sessionId: null, frameId: null, entries: [] };
}

export function hoverCachePut(cache: HoverCache, entry: HoverCacheEntry): HoverCache {
  const sameFrame = cache.sessionId === entry.sessionId && cache.frameId === entry.frameId;
  const kept = sameFrame
    ? cache.entries.filter((existing) => existing.expression !== entry.expression)
    : [];
  return { sessionId: entry.sessionId, frameId: entry.frameId, entries: [...kept, entry] };
}

export function hoverCacheGet(
  cache: HoverCache,
  sessionId: string,
  frameId: number,
  expression: string,
): HoverCacheEntry | null {
  if (cache.sessionId !== sessionId || cache.frameId !== frameId) return null;
  return cache.entries.find((entry) => entry.expression === expression) ?? null;
}

/** Stepping/continuing drops every cached hover value. */
export function hoverCacheInvalidate(cache: HoverCache): HoverCache {
  void cache;
  return emptyHoverCache();
}
