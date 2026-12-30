/**
 * Debug console REPL (VS Code parity §12): the pure input model behind
 * the debug console — whether Enter evaluates, continues onto another
 * line, or does nothing, plus input history navigation. Evaluation
 * itself belongs to the debug adapter; this only decides what the
 * console does with the text the user typed.
 *
 * Continuation follows VS Code: input with an unclosed bracket,
 * string, template literal, block comment or regex literal is
 * incomplete, so Enter inserts a continuation line instead of
 * evaluating a fragment. A mismatched closer is complete input — the
 * adapter reports the syntax error, the console never swallows it by
 * waiting for more text that cannot fix it.
 */

export type DebugConsoleInput =
  | { state: 'empty' }
  | { state: 'complete'; expression: string }
  | { state: 'incomplete' /** Unclosed openers, outermost first. */; open: string[] };

const OPENERS: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
const CLOSERS = new Set([')', ']', '}']);

/** Characters after which `/` starts a regex rather than dividing. */
const REGEX_PREFIX = new Set([
  '(',
  '[',
  '{',
  ',',
  ';',
  ':',
  '=',
  '!',
  '&',
  '|',
  '?',
  '+',
  '-',
  '*',
  '%',
  '<',
  '>',
  '^',
  '~',
]);

type ScanMode =
  'code' | 'single' | 'double' | 'template' | 'line-comment' | 'block-comment' | 'regex';

interface ScanState {
  stack: string[];
  mode: ScanMode;
  regexClass: boolean;
  previousSignificant: string;
}

/** Advance inside a string/comment/template/regex; extra chars consumed. */
function stepLiteral(state: ScanState, char: string, next: string): number {
  switch (state.mode) {
    case 'line-comment':
      if (char === '\n') state.mode = 'code';
      return 0;
    case 'block-comment':
      if (char !== '*' || next !== '/') return 0;
      state.mode = 'code';
      return 1;
    case 'single':
    case 'double':
      if (char === '\\') return 1;
      // An unterminated string ends at the line; more input cannot close it.
      if (char === (state.mode === 'single' ? "'" : '"') || char === '\n') state.mode = 'code';
      return 0;
    case 'template':
      if (char === '\\') return 1;
      if (char === '`') state.mode = 'code';
      if (char !== '$' || next !== '{') return 0;
      state.stack.push('${');
      state.mode = 'code';
      return 1;
    case 'regex':
      return stepRegex(state, char);
    case 'code':
      return 0;
  }
}

function stepRegex(state: ScanState, char: string): number {
  if (char === '\\') return 1;
  if (char === '[') state.regexClass = true;
  else if (char === ']') state.regexClass = false;
  else if ((char === '/' && !state.regexClass) || char === '\n') state.mode = 'code';
  return 0;
}

const LITERAL_START: Record<string, ScanMode> = {
  "'": 'single',
  '"': 'double',
  '`': 'template',
};

/** Advance in code; extra chars consumed. */
function stepCode(state: ScanState, char: string, next: string): number {
  if (char === '/' && (next === '/' || next === '*')) {
    state.mode = next === '/' ? 'line-comment' : 'block-comment';
    return 1;
  }
  const literal = LITERAL_START[char];
  if (literal) state.mode = literal;
  else if (char === '/' && REGEX_PREFIX.has(state.previousSignificant || '(')) {
    state.mode = 'regex';
    state.regexClass = false;
  } else if (char in OPENERS) state.stack.push(char);
  else if (CLOSERS.has(char)) closeBracket(state, char);
  if (!/\s/.test(char)) state.previousSignificant = char;
  return 0;
}

function closeBracket(state: ScanState, char: string): void {
  const top = state.stack[state.stack.length - 1];
  if (top === '${' && char === '}') {
    state.stack.pop();
    state.mode = 'template';
  } else if (top !== undefined && OPENERS[top] === char) state.stack.pop();
  // A closer matching nothing is left for the adapter to reject.
}

const MODE_OPENER: Partial<Record<ScanMode, string>> = {
  template: '`',
  single: "'",
  double: '"',
  'block-comment': '/*',
  regex: '/',
};

/**
 * Classify debug-console input. Template interpolation nests: a `}`
 * that closes an interpolation returns to the template instead of
 * closing a brace opened in code.
 */
export function classifyDebugConsoleInput(text: string): DebugConsoleInput {
  if (text.trim() === '') return { state: 'empty' };
  const state: ScanState = { stack: [], mode: 'code', regexClass: false, previousSignificant: '' };
  for (let i = 0; i < text.length; i++) {
    const char = text[i] ?? '';
    const next = text[i + 1] ?? '';
    i += state.mode === 'code' ? stepCode(state, char, next) : stepLiteral(state, char, next);
  }
  const open = [...state.stack];
  const modeOpener = MODE_OPENER[state.mode];
  if (modeOpener) open.push(modeOpener);
  if (open.length > 0) return { state: 'incomplete', open };
  return { state: 'complete', expression: text.trim() };
}

export type DebugConsoleEnter =
  | { action: 'ignore' }
  | { action: 'continue'; open: string[] }
  | { action: 'evaluate'; expression: string };

/** What pressing Enter in the debug console does with `text`. */
export function debugConsoleEnter(text: string): DebugConsoleEnter {
  const input = classifyDebugConsoleInput(text);
  switch (input.state) {
    case 'empty':
      return { action: 'ignore' };
    case 'incomplete':
      return { action: 'continue', open: input.open };
    case 'complete':
      return { action: 'evaluate', expression: input.expression };
  }
}

export interface DebugConsoleHistory {
  /** Evaluated expressions, oldest first. */
  entries: string[];
  /** Position while navigating, or null when editing a fresh draft. */
  index: number | null;
  /** The in-progress draft stashed when navigation started. */
  draft: string;
}

export const DEBUG_CONSOLE_HISTORY_CAP = 100;

export function emptyDebugConsoleHistory(): DebugConsoleHistory {
  return { entries: [], index: null, draft: '' };
}

/**
 * Record an evaluated expression. Blank input and an immediate repeat
 * of the last entry add nothing; the oldest entries fall off at `cap`.
 * Navigation always resets to a fresh draft.
 */
export function pushDebugConsoleHistory(
  history: DebugConsoleHistory,
  expression: string,
  cap: number = DEBUG_CONSOLE_HISTORY_CAP,
): DebugConsoleHistory {
  const trimmed = expression.trim();
  if (trimmed === '' || history.entries[history.entries.length - 1] === trimmed) {
    return { entries: history.entries, index: null, draft: '' };
  }
  const limit = Math.max(1, Math.floor(cap));
  const entries = [...history.entries, trimmed].slice(-limit);
  return { entries, index: null, draft: '' };
}

/**
 * Move through history. `current` is the text currently in the input:
 * stepping up from a fresh draft stashes it, stepping back down past
 * the newest entry restores it. Returns the history to keep and the
 * text to show; at either end the text is unchanged.
 */
export function navigateDebugConsoleHistory(
  history: DebugConsoleHistory,
  direction: 'up' | 'down',
  current: string,
): { history: DebugConsoleHistory; text: string } {
  const { entries } = history;
  if (entries.length === 0) return { history, text: current };
  if (direction === 'up') {
    if (history.index === null) {
      const index = entries.length - 1;
      return {
        history: { entries, index, draft: current },
        text: entries[index] ?? current,
      };
    }
    const index = Math.max(0, history.index - 1);
    return { history: { ...history, index }, text: entries[index] ?? current };
  }
  if (history.index === null) return { history, text: current };
  if (history.index >= entries.length - 1) {
    return {
      history: { entries, index: null, draft: '' },
      text: history.draft,
    };
  }
  const index = history.index + 1;
  return { history: { ...history, index }, text: entries[index] ?? current };
}
