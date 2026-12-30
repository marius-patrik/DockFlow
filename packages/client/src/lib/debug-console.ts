/**
 * Debug Console depth (VS Code parity §12, PLAN 45): the model behind
 * the Debug Console panel — streamed adapter output, REPL submission
 * and history, evaluated-result typing for coloured rendering, source
 * links in output, filtering and copy. Pure, shared client/server;
 * rendering the panel and sending the evaluate request to a debug
 * adapter remain.
 *
 * Fail-closed with named issues: an empty or syntactically incomplete
 * REPL expression, or evaluation with no paused frame, is refused by
 * name instead of being sent to the adapter half-formed. Streamed
 * output is line-buffered per category, so a chunk boundary never
 * splits a rendered line, and sequence numbers only ever grow — clear
 * and cap-eviction never reuse a key.
 */

export type DebugReplCategory =
  | 'stdout'
  | 'stderr'
  | 'console'
  | 'important'
  | 'telemetry'
  | 'repl-input'
  | 'repl-result'
  | 'repl-error';

export type DebugValueKind =
  | 'number'
  | 'bigint'
  | 'string'
  | 'boolean'
  | 'null'
  | 'undefined'
  | 'function'
  | 'array'
  | 'object'
  | 'error'
  | 'symbol'
  | 'unknown';

export interface DebugConsoleSource {
  path: string;
  line: number;
  column?: number | undefined;
}

export interface DebugReplEntry {
  seq: number;
  category: DebugReplCategory;
  text: string;
  /** Adapter-reported location for output entries, when known. */
  source?: DebugConsoleSource | undefined;
  /** REPL result only: coloured-rendering kind of the value. */
  valueKind?: DebugValueKind | undefined;
  /** REPL result only: adapter handle for expanding the value. */
  variablesReference?: number | undefined;
}

export interface DebugReplConsoleState {
  entries: DebugReplEntry[];
  nextSeq: number;
  /** Submitted expressions, oldest first, consecutive duplicates folded. */
  history: string[];
  /** Index into history while navigating; null when editing fresh input. */
  historyIndex: number | null;
  /** Draft preserved when history navigation starts. */
  draft: string;
  /** Trailing partial line per streamed category, awaiting its newline. */
  partials: Partial<Record<DebugReplCategory, string>>;
  entryCap: number;
  historyCap: number;
}

export interface DebugConsoleIssue {
  code: 'empty-expression' | 'incomplete-expression' | 'not-paused' | 'no-frame';
  message: string;
}

const DEFAULT_ENTRY_CAP = 2000;
const DEFAULT_HISTORY_CAP = 200;

const cap = (value: number | undefined, fallback: number): number =>
  value !== undefined && Number.isInteger(value) && value > 0 ? value : fallback;

export function createDebugReplConsole(
  options: { entryCap?: number | undefined; historyCap?: number | undefined } = {},
): DebugReplConsoleState {
  return {
    entries: [],
    nextSeq: 1,
    history: [],
    historyIndex: null,
    draft: '',
    partials: {},
    entryCap: cap(options.entryCap, DEFAULT_ENTRY_CAP),
    historyCap: cap(options.historyCap, DEFAULT_HISTORY_CAP),
  };
}

function pushEntries(
  state: DebugReplConsoleState,
  added: Array<Omit<DebugReplEntry, 'seq'>>,
): DebugReplConsoleState {
  if (added.length === 0) return state;
  const entries = [
    ...state.entries,
    ...added.map((entry, index) => ({ ...entry, seq: state.nextSeq + index })),
  ];
  return {
    ...state,
    entries:
      entries.length > state.entryCap ? entries.slice(entries.length - state.entryCap) : entries,
    nextSeq: state.nextSeq + added.length,
  };
}

/**
 * Append one streamed output chunk (adapter `output` event). Complete
 * lines become entries immediately; a trailing partial line is held
 * per category until its newline arrives or `flushDebugOutput` runs,
 * so interleaved stdout/stderr chunks never splice into one line.
 */
export function appendDebugOutput(
  state: DebugReplConsoleState,
  category: DebugReplCategory,
  chunk: string,
  source?: DebugConsoleSource | undefined,
): DebugReplConsoleState {
  if (chunk === '') return state;
  const buffered = (state.partials[category] ?? '') + chunk;
  const lines = buffered.split('\n');
  const partial = lines.pop() ?? '';
  const next = pushEntries(
    state,
    lines.map((text) => ({
      category,
      text: text.endsWith('\r') ? text.slice(0, -1) : text,
      source,
    })),
  );
  return { ...next, partials: { ...next.partials, [category]: partial } };
}

/** Emit held partial lines (session end / adapter exit), in category order. */
export function flushDebugOutput(state: DebugReplConsoleState): DebugReplConsoleState {
  const order: DebugReplCategory[] = ['stdout', 'stderr', 'console', 'important', 'telemetry'];
  const added = order
    .map((category) => ({ category, text: state.partials[category] ?? '' }))
    .filter((entry) => entry.text !== '');
  return { ...pushEntries(state, added), partials: {} };
}

export type ReplCompleteness = 'complete' | 'incomplete' | 'invalid';

/**
 * Whether an expression can be submitted or needs a continuation line:
 * unclosed brackets/strings/comments are incomplete, a closer with no
 * opener is invalid (submitted anyway — the adapter reports the error,
 * exactly as VS Code lets it). Brackets inside strings and comments
 * do not count.
 */
/** Index past a quoted string starting at `start`, or null when unclosed. */
function skipQuoted(expression: string, start: number): number | null {
  const quote = expression[start];
  let i = start + 1;
  while (i < expression.length) {
    const ch = expression[i] ?? '';
    if (ch === '\\') i += 2;
    else if (ch === quote) return i + 1;
    else if (ch === '\n' && quote !== '`') return null;
    else i += 1;
  }
  return null;
}

/** Index past a comment starting at `start`, or null when unclosed. */
function skipComment(expression: string, start: number): number | null {
  if (expression[start + 1] === '/') {
    const end = expression.indexOf('\n', start);
    return end === -1 ? expression.length : end + 1;
  }
  const end = expression.indexOf('*/', start + 2);
  return end === -1 ? null : end + 2;
}

export function replCompleteness(expression: string): ReplCompleteness {
  const stack: string[] = [];
  const closer: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  let i = 0;
  while (i < expression.length) {
    const ch = expression[i] ?? '';
    const skipped =
      ch === '/' && (expression[i + 1] === '/' || expression[i + 1] === '*')
        ? skipComment(expression, i)
        : ch === "'" || ch === '"' || ch === '`'
          ? skipQuoted(expression, i)
          : undefined;
    if (skipped === null) return 'incomplete';
    if (skipped !== undefined) {
      i = skipped;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') stack.push(ch);
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.pop() !== closer[ch]) return 'invalid';
    }
    i += 1;
  }
  return stack.length > 0 ? 'incomplete' : 'complete';
}

export interface DebugReplPlan {
  expression: string;
  frameId: number;
  context: 'repl';
}

/**
 * Submit one REPL expression: refuses by name when empty, incomplete
 * (unless `force`, the explicit multiline submit) or unpaused, else
 * records the input entry + history and returns the evaluate plan for
 * the adapter. History navigation resets on every accepted submit.
 */
export function submitDebugRepl(
  state: DebugReplConsoleState,
  expression: string,
  session: { paused: boolean; frameId?: number | undefined },
  options: { force?: boolean | undefined } = {},
): { state: DebugReplConsoleState; plan?: DebugReplPlan | undefined; issues: DebugConsoleIssue[] } {
  const trimmed = expression.trim();
  if (trimmed === '') {
    return {
      state,
      issues: [{ code: 'empty-expression', message: 'debug console expression is empty' }],
    };
  }
  if (!options.force && replCompleteness(expression) === 'incomplete') {
    return {
      state,
      issues: [
        {
          code: 'incomplete-expression',
          message: 'expression is incomplete; keep editing or force-submit',
        },
      ],
    };
  }
  if (!session.paused) {
    return {
      state,
      issues: [{ code: 'not-paused', message: 'debug console evaluation needs a paused session' }],
    };
  }
  if (session.frameId === undefined) {
    return {
      state,
      issues: [{ code: 'no-frame', message: 'debug console evaluation needs an active frame' }],
    };
  }
  const history =
    state.history[state.history.length - 1] === expression
      ? state.history
      : [...state.history, expression].slice(-state.historyCap);
  const next = pushEntries({ ...state, history, historyIndex: null, draft: '' }, [
    { category: 'repl-input', text: expression },
  ]);
  return {
    state: next,
    plan: { expression, frameId: session.frameId, context: 'repl' },
    issues: [],
  };
}

/**
 * Coloured-rendering kind of an evaluated value. The adapter's declared
 * type wins when it names a kind; otherwise the rendered text is
 * classified (quoted string, number, boolean, null/undefined, array,
 * function, Error, …) and anything else stays an expandable object.
 */
export function classifyDebugConsoleValue(
  text: string,
  declaredType?: string | undefined,
): DebugValueKind {
  const declared = (declaredType ?? '').trim().toLowerCase();
  const declaredKinds: DebugValueKind[] = [
    'number',
    'bigint',
    'string',
    'boolean',
    'null',
    'undefined',
    'function',
    'array',
    'object',
    'error',
    'symbol',
  ];
  if ((declaredKinds as string[]).includes(declared)) return declared as DebugValueKind;
  const value = text.trim();
  if (value === 'null') return 'null';
  if (value === 'undefined') return 'undefined';
  if (value === 'true' || value === 'false') return 'boolean';
  if (
    /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) ||
    value === 'NaN' ||
    /^-?Infinity$/.test(value)
  )
    return 'number';
  if (/^-?\d+n$/.test(value)) return 'bigint';
  if (
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2) ||
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith('`') && value.endsWith('`') && value.length >= 2)
  )
    return 'string';
  if (value.startsWith('[')) return 'array';
  if (/^(?:async\s+)?function\b/.test(value) || value.includes('=>')) return 'function';
  if (/^(?:[A-Za-z]*Error|Error)\b/.test(value)) return 'error';
  if (value.startsWith('Symbol(')) return 'symbol';
  if (value.startsWith('{') || /^[A-Za-z_$][\w$]*\s*\{/.test(value)) return 'object';
  return 'unknown';
}

/** Record an adapter evaluate result as a typed, expandable entry. */
export function recordDebugReplResult(
  state: DebugReplConsoleState,
  result: {
    text: string;
    type?: string | undefined;
    variablesReference?: number | undefined;
  },
): DebugReplConsoleState {
  return pushEntries(state, [
    {
      category: 'repl-result',
      text: result.text,
      valueKind: classifyDebugConsoleValue(result.text, result.type),
      variablesReference:
        result.variablesReference !== undefined && result.variablesReference > 0
          ? result.variablesReference
          : undefined,
    },
  ]);
}

/** Record an adapter evaluate failure; the session stays usable. */
export function recordDebugReplError(
  state: DebugReplConsoleState,
  message: string,
): DebugReplConsoleState {
  return pushEntries(state, [{ category: 'repl-error', text: message }]);
}

/**
 * History navigation (Up/Down in the REPL input). The first Up stashes
 * the current draft; Down past the newest entry restores it. At either
 * end the value clamps instead of wrapping.
 */
export function navigateDebugReplHistory(
  state: DebugReplConsoleState,
  direction: 'previous' | 'next',
  currentInput: string,
): { state: DebugReplConsoleState; value: string } {
  if (state.history.length === 0) return { state, value: currentInput };
  if (direction === 'previous') {
    const index =
      state.historyIndex === null ? state.history.length - 1 : Math.max(0, state.historyIndex - 1);
    return {
      state: {
        ...state,
        historyIndex: index,
        draft: state.historyIndex === null ? currentInput : state.draft,
      },
      value: state.history[index] ?? currentInput,
    };
  }
  if (state.historyIndex === null) return { state, value: currentInput };
  if (state.historyIndex >= state.history.length - 1) {
    return { state: { ...state, historyIndex: null }, value: state.draft };
  }
  const index = state.historyIndex + 1;
  return { state: { ...state, historyIndex: index }, value: state.history[index] ?? currentInput };
}

/** Clear entries and partials; history and sequence numbers survive. */
export function clearDebugReplConsole(state: DebugReplConsoleState): DebugReplConsoleState {
  return { ...state, entries: [], partials: {} };
}

export interface DebugConsoleFilter {
  categories?: DebugReplCategory[] | undefined;
  query?: string | undefined;
  errorsOnly?: boolean | undefined;
}

/** Entries matching a category set / substring query / errors-only toggle. */
export function filterDebugConsoleEntries(
  entries: DebugReplEntry[],
  filter: DebugConsoleFilter = {},
): DebugReplEntry[] {
  const query = (filter.query ?? '').trim().toLowerCase();
  return entries.filter((entry) => {
    if (filter.categories && !filter.categories.includes(entry.category)) return false;
    if (filter.errorsOnly && entry.category !== 'stderr' && entry.category !== 'repl-error')
      return false;
    if (query !== '' && !entry.text.toLowerCase().includes(query)) return false;
    return true;
  });
}

/** Per-category counts plus the error total a panel badge renders. */
export function debugConsoleSummary(entries: DebugReplEntry[]): {
  total: number;
  errors: number;
  byCategory: Record<DebugReplCategory, number>;
} {
  const byCategory: Record<DebugReplCategory, number> = {
    stdout: 0,
    stderr: 0,
    console: 0,
    important: 0,
    telemetry: 0,
    'repl-input': 0,
    'repl-result': 0,
    'repl-error': 0,
  };
  for (const entry of entries) byCategory[entry.category] += 1;
  return {
    total: entries.length,
    errors: byCategory.stderr + byCategory['repl-error'],
    byCategory,
  };
}

export interface DebugConsoleSourceLink extends DebugConsoleSource {
  /** Character span of the matched location inside the entry text. */
  start: number;
  end: number;
}

const SOURCE_LINK =
  /((?:[A-Za-z]:[\\/]|\/|\.{1,2}\/)?[\w@.+-]+(?:[\\/][\w@.+-]+)*\.[A-Za-z][\w]*):(\d+)(?::(\d+))?/g;

/**
 * Click-to-open locations inside one output line: `src/main.ts:42:7`,
 * stack-frame `at run (/app/src/main.ts:42:7)` and Windows paths.
 * Bare `12:30` times and `http://` URLs never match (a file extension
 * and a line number are both required).
 */
export function debugConsoleSourceLinks(text: string): DebugConsoleSourceLink[] {
  const links: DebugConsoleSourceLink[] = [];
  for (const match of text.matchAll(SOURCE_LINK)) {
    const [whole, path, line, column] = match;
    if (!path || !line || match.index === undefined) continue;
    if (/(?:https?|ftp):\/{0,2}\S*$/i.test(text.slice(0, match.index))) continue;
    links.push({
      path,
      line: Number.parseInt(line, 10),
      column: column ? Number.parseInt(column, 10) : undefined,
      start: match.index,
      end: match.index + whole.length,
    });
  }
  return links;
}

/** Plain-text copy of (filtered) entries; REPL input keeps its `>` prompt. */
export function debugConsoleCopyText(entries: DebugReplEntry[]): string {
  return entries
    .map((entry) => (entry.category === 'repl-input' ? `> ${entry.text}` : entry.text))
    .join('\n');
}

const CATEGORIES: DebugReplCategory[] = [
  'stdout',
  'stderr',
  'console',
  'important',
  'telemetry',
  'repl-input',
  'repl-result',
  'repl-error',
];

/**
 * Junk-tolerant restore of a persisted console (history survives across
 * sessions in VS Code): unknown categories/keys drop, history folds
 * consecutive duplicates and caps, and `nextSeq` resumes past every
 * restored entry so keys never collide.
 */
export function parsePersistedDebugConsole(raw: unknown): DebugReplConsoleState {
  const base = createDebugReplConsole();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return base;
  const record = raw as Record<string, unknown>;
  const history: string[] = [];
  for (const item of Array.isArray(record.history) ? record.history : []) {
    if (typeof item !== 'string' || item === '') continue;
    if (history[history.length - 1] !== item) history.push(item);
  }
  const entries: DebugReplEntry[] = [];
  for (const item of Array.isArray(record.entries) ? record.entries : []) {
    if (typeof item !== 'object' || item === null) continue;
    const entry = item as Record<string, unknown>;
    if (
      typeof entry.seq !== 'number' ||
      !Number.isInteger(entry.seq) ||
      entry.seq < 1 ||
      typeof entry.text !== 'string' ||
      !(CATEGORIES as string[]).includes(entry.category as string)
    )
      continue;
    entries.push({
      seq: entry.seq,
      category: entry.category as DebugReplCategory,
      text: entry.text,
    });
  }
  entries.sort((a, b) => a.seq - b.seq);
  const kept = entries.slice(-base.entryCap);
  return {
    ...base,
    entries: kept,
    history: history.slice(-base.historyCap),
    nextSeq: kept.length > 0 ? (kept[kept.length - 1]?.seq ?? 0) + 1 : 1,
  };
}
