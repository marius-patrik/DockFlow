/**
 * Debug hover evaluation (VS Code parity §12, PLAN 48): the engine
 * behind hovering a variable in the editor while paused — extracting
 * the expression under the cursor from a source line, gating the
 * evaluation on session state and adapter capability, and tracking
 * in-flight requests so a slow adapter answer never lands on the
 * wrong hover. Pure, shared client/server; rendering the hover card
 * and speaking DAP `evaluate` (context `hover`) remain.
 *
 * Fail-closed with named refusals: a keyword, a literal, text inside
 * a string or comment, and a member of a call result (`foo().bar` —
 * evaluating it would re-invoke `foo`) yield no expression, never a
 * guess. Hovering a member evaluates the chain up to that member
 * (`user.profile` when hovering `profile`), matching VS Code; the
 * chain is never extended past the hovered segment, and a call is
 * never included, so hovering can never run debuggee code beyond a
 * property read the adapter itself performs.
 */

export type HoverRefusal =
  | 'invalid-column'
  | 'no-expression'
  | 'keyword'
  | 'literal'
  | 'in-string'
  | 'in-comment'
  | 'call-result';

export interface HoverExpression {
  /** Expression to evaluate, exactly as written in the source. */
  expression: string;
  /** Root identifier of the chain, e.g. `user` in `user.profile`. */
  root: string;
  /** Chain segments after the root: property names and `[index]` texts. */
  segments: string[];
  /** 1-based column where the expression starts. */
  startColumn: number;
  /** 1-based column just past the expression (exclusive). */
  endColumn: number;
}

export type HoverExtraction =
  { ok: true; hover: HoverExpression } | { ok: false; reason: HoverRefusal };

const KEYWORDS = new Set([
  'await',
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
  'finally',
  'for',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'let',
  'new',
  'return',
  'super',
  'switch',
  'throw',
  'try',
  'typeof',
  'var',
  'void',
  'while',
  'yield',
]);

const LITERALS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);

const IDENT_PART = /[\p{L}\p{N}_$]/u;

function isIdentPart(ch: string | undefined): boolean {
  return ch !== undefined && IDENT_PART.test(ch);
}

/**
 * Scan the line up to `index`, reporting whether that position sits
 * inside a string literal or a comment. Template literals count as
 * strings whole (a `${...}` interpolation is not hover-evaluated).
 */
function contextAt(line: string, index: number): 'code' | 'string' | 'comment' {
  let i = 0;
  while (i < index) {
    const ch = line[i];
    const next = line[i + 1];
    if (ch === '/' && next === '/') return 'comment';
    if (ch === '/' && next === '*') {
      const close = line.indexOf('*/', i + 2);
      if (close === -1 || index < close + 2) return 'comment';
      i = close + 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < line.length && line[j] !== ch) {
        if (line[j] === '\\') j += 1;
        j += 1;
      }
      if (index <= j) return 'string';
      i = j + 1;
      continue;
    }
    i += 1;
  }
  return 'code';
}

/** Index just past the identifier starting at `start`. */
function identEnd(line: string, start: number): number {
  let i = start;
  while (isIdentPart(line[i])) i += 1;
  return i;
}

/** Index where the identifier ending at `end` (exclusive) starts. */
function identStart(line: string, end: number): number {
  let i = end;
  while (i > 0 && isIdentPart(line[i - 1])) i -= 1;
  return i;
}

/**
 * Match a `[...]` index segment ending at `close` (the `]` index),
 * returning the `[` index, or -1 when the bracket content is not a
 * plain number, string, or identifier chain we may evaluate.
 */
function indexSegmentStart(line: string, close: number): number {
  const open = line.lastIndexOf('[', close);
  if (open === -1) return -1;
  const inner = line.slice(open + 1, close).trim();
  if (/^\d+$/.test(inner)) return open;
  if (/^('([^'\\]|\\.)*'|"([^"\\]|\\.)*")$/.test(inner)) return open;
  if (/^[\p{L}_$][\p{L}\p{N}_$]*(\??\.[\p{L}_$][\p{L}\p{N}_$]*)*$/u.test(inner)) return open;
  return -1;
}

type ChainWalk =
  | { ok: true; root: string; segments: string[]; cursor: number }
  | { ok: false; reason: HoverRefusal };

/** Walk `.name`, `?.name`, `.#name` and `[index]` segments leftwards. */
function walkChainLeft(line: string, hovered: string, start: number, endIn: number): ChainWalk {
  const segments: string[] = [];
  let root = hovered;
  let cursor = start;
  let end = endIn;
  for (;;) {
    if (line[cursor - 1] === '#') cursor -= 1;
    if (line[cursor - 1] === '.' && line[cursor - 2] === '?') {
      segments.unshift(line.slice(cursor - 2, end));
      cursor -= 2;
    } else if (line[cursor - 1] === '.') {
      segments.unshift(line.slice(cursor - 1, end));
      cursor -= 1;
    } else if (line[cursor - 1] === ']') {
      const open = indexSegmentStart(line, cursor - 1);
      if (open === -1) return { ok: false, reason: 'no-expression' };
      segments.unshift(line.slice(open, cursor));
      cursor = open;
    } else {
      break;
    }
    // The segment before the separator must be an identifier or a
    // further index; a call result is refused, anything else ends
    // the chain only when no separator was consumed (handled above).
    if (line[cursor - 1] === ')') return { ok: false, reason: 'call-result' };
    if (line[cursor - 1] === ']') {
      end = cursor;
      continue;
    }
    if (!isIdentPart(line[cursor - 1])) return { ok: false, reason: 'no-expression' };
    end = cursor;
    const segStart = identStart(line, end);
    if (/^\d/.test(line[segStart] ?? '')) return { ok: false, reason: 'literal' };
    root = line.slice(segStart, end);
    cursor = segStart;
  }
  return { ok: true, root, segments, cursor };
}

/**
 * Extract the hover expression at a 1-based column of a source line.
 * The cursor may sit anywhere inside the hovered identifier; the
 * result covers the member chain from its root up to that identifier.
 */
export function extractHoverExpression(line: string, column: number): HoverExtraction {
  if (!Number.isInteger(column) || column < 1 || column > line.length + 1) {
    return { ok: false, reason: 'invalid-column' };
  }
  const index = column - 1;
  const context = contextAt(line, index);
  if (context === 'string') return { ok: false, reason: 'in-string' };
  if (context === 'comment') return { ok: false, reason: 'in-comment' };

  // Resolve the hovered identifier: the one containing the cursor, or
  // ending exactly at it (cursor just past the last character).
  let end: number;
  if (isIdentPart(line[index]) && !/^\d$/.test(line[index] ?? '')) {
    end = identEnd(line, index);
  } else if (isIdentPart(line[index - 1])) {
    end = index;
  } else {
    return { ok: false, reason: 'no-expression' };
  }
  const start = identStart(line, end);
  if (/^\d/.test(line[start] ?? '')) return { ok: false, reason: 'literal' };
  const hovered = line.slice(start, end);

  const walk = walkChainLeft(line, hovered, start, end);
  if (!walk.ok) return walk;
  const { root, segments, cursor } = walk;

  if (segments.length === 0) {
    if (KEYWORDS.has(hovered)) return { ok: false, reason: 'keyword' };
    if (LITERALS.has(hovered)) return { ok: false, reason: 'literal' };
  } else if (KEYWORDS.has(root) && root !== 'this') {
    return { ok: false, reason: 'keyword' };
  }
  if (root === 'this' && segments.length === 0) {
    // `this` alone is a valid hover target.
  } else if (LITERALS.has(root)) {
    return { ok: false, reason: 'literal' };
  }

  return {
    ok: true,
    hover: {
      expression: line.slice(cursor, hoveredEnd(line, column - 1)),
      root,
      segments,
      startColumn: cursor + 1,
      endColumn: hoveredEnd(line, column - 1) + 1,
    },
  };
}

/** Index just past the identifier at or ending at `index`. */
function hoveredEnd(line: string, index: number): number {
  return isIdentPart(line[index]) ? identEnd(line, index) : index;
}

export type HoverGateRefusal = HoverRefusal | 'not-paused' | 'no-frame' | 'hover-unsupported';

export interface HoverEvaluationPlan {
  expression: string;
  frameId: number;
  context: 'hover';
  /** Identity of one evaluation: same key, same value, while stopped. */
  cacheKey: string;
}

export type HoverPlan =
  { ok: true; plan: HoverEvaluationPlan } | { ok: false; reason: HoverGateRefusal };

export interface HoverGateInput {
  line: string;
  column: number;
  /** Session lifecycle state; only a paused session evaluates. */
  sessionState: string;
  /** Selected stack frame the expression evaluates in. */
  frameId?: number | undefined;
  /** Adapter capability `supportsEvaluateForHovers`; absent = no. */
  supportsEvaluateForHovers?: boolean | undefined;
  sessionId: string;
  /** Increments on every stop, so stepped values never serve stale. */
  stopGeneration: number;
}

/** Decide whether a hover evaluates, and under what cache identity. */
export function planHoverEvaluation(input: HoverGateInput): HoverPlan {
  if (input.sessionState !== 'paused') return { ok: false, reason: 'not-paused' };
  if (input.frameId === undefined || !Number.isInteger(input.frameId) || input.frameId < 0) {
    return { ok: false, reason: 'no-frame' };
  }
  if (input.supportsEvaluateForHovers !== true) {
    return { ok: false, reason: 'hover-unsupported' };
  }
  const extraction = extractHoverExpression(input.line, input.column);
  if (!extraction.ok) return extraction;
  const { expression } = extraction.hover;
  return {
    ok: true,
    plan: {
      expression,
      frameId: input.frameId,
      context: 'hover',
      cacheKey: `${input.sessionId}:${input.stopGeneration}:${input.frameId}:${expression}`,
    },
  };
}

export interface HoverOutcome {
  /** Adapter-rendered value, e.g. `42`, `'text'`, `{…}`. */
  value: string;
  type?: string | undefined;
  /** > 0 when the value has children the hover can expand. */
  variablesReference?: number | undefined;
}

export interface HoverDisplay {
  expression: string;
  value: string;
  type?: string | undefined;
  expandable: boolean;
  /** True when the value was cut to the display cap. */
  truncated: boolean;
}

/** Shape an adapter outcome for the hover card, capping long values. */
export function hoverDisplay(
  expression: string,
  outcome: HoverOutcome,
  maxValueLength = 200,
): HoverDisplay {
  const cap = Math.max(1, Math.floor(maxValueLength));
  const truncated = outcome.value.length > cap;
  return {
    expression,
    value: truncated ? `${outcome.value.slice(0, cap)}…` : outcome.value,
    type: outcome.type,
    expandable: (outcome.variablesReference ?? 0) > 0,
    truncated,
  };
}

interface HoverRequest {
  id: number;
  cacheKey: string;
  expression: string;
}

export interface HoverTracker {
  nextId: number;
  /** The one hover currently shown; older answers are stale. */
  current?: HoverRequest | undefined;
  /** Successful values by cache key, for this stop generation. */
  cache: Record<string, HoverDisplay>;
}

export function createHoverTracker(): HoverTracker {
  return { nextId: 1, cache: {} };
}

export type HoverBegin =
  | { kind: 'cached'; display: HoverDisplay; tracker: HoverTracker }
  | { kind: 'pending'; requestId: number; tracker: HoverTracker }
  | { kind: 'in-flight'; requestId: number; tracker: HoverTracker };

/**
 * Begin showing a hover: serve the cached value for this stop, join
 * the identical in-flight request, or start a new one (superseding
 * whatever hover was current).
 */
export function beginHover(tracker: HoverTracker, plan: HoverEvaluationPlan): HoverBegin {
  const cached = tracker.cache[plan.cacheKey];
  if (cached) {
    return {
      kind: 'cached',
      display: cached,
      tracker: {
        ...tracker,
        current: { id: tracker.nextId, cacheKey: plan.cacheKey, expression: plan.expression },
        nextId: tracker.nextId + 1,
      },
    };
  }
  if (tracker.current?.cacheKey === plan.cacheKey) {
    return { kind: 'in-flight', requestId: tracker.current.id, tracker };
  }
  const request: HoverRequest = {
    id: tracker.nextId,
    cacheKey: plan.cacheKey,
    expression: plan.expression,
  };
  return {
    kind: 'pending',
    requestId: request.id,
    tracker: { ...tracker, current: request, nextId: tracker.nextId + 1 },
  };
}

export type HoverResolve =
  | { kind: 'shown'; display: HoverDisplay; tracker: HoverTracker }
  | { kind: 'error'; message: string; tracker: HoverTracker }
  | { kind: 'stale'; tracker: HoverTracker };

/**
 * Record an adapter answer. An answer for a superseded hover is
 * stale and dropped; an error is shown but never cached, so moving
 * the mouse away and back retries instead of pinning the failure.
 */
export function resolveHover(
  tracker: HoverTracker,
  requestId: number,
  outcome: { ok: true; value: HoverOutcome } | { ok: false; message: string },
): HoverResolve {
  const current = tracker.current;
  if (!current || current.id !== requestId) return { kind: 'stale', tracker };
  if (!outcome.ok) {
    return {
      kind: 'error',
      message: outcome.message,
      tracker: { ...tracker, current: undefined },
    };
  }
  const display = hoverDisplay(current.expression, outcome.value);
  return {
    kind: 'shown',
    display,
    tracker: {
      ...tracker,
      cache: { ...tracker.cache, [current.cacheKey]: display },
    },
  };
}

/**
 * Drop all hover state when execution resumes or steps: cached
 * values describe the old stop and must never serve again. The id
 * counter keeps rising so a late answer stays stale.
 */
export function invalidateHover(tracker: HoverTracker): HoverTracker {
  return { nextId: tracker.nextId, cache: {} };
}
