/**
 * Debug watch expressions (VS Code parity §12, PLAN row 45): the
 * Watch section of the Run and Debug view — the ordered expression
 * list the user pins, the evaluation requests sent to the debug
 * adapter for the active stack frame, and the rows rendered from
 * the adapter's answers. Pure, shared client/server; evaluating
 * expressions (the adapter's job, DAP `evaluate` with context
 * `watch`) and rendering the section remain.
 *
 * Fail-closed with named issues: an empty or duplicate expression,
 * an edit/move/remove naming an unknown id, an evaluation for an
 * unknown watch, and evaluation requests with no active frame are
 * reported, never silently applied or sent half-formed. Persisted
 * shapes normalise defensively (junk entries dropped and named,
 * caps honoured) so old saves stay valid.
 */

export interface WatchExpression {
  id: string;
  expression: string;
}

export interface WatchIssue {
  code:
    | 'missing-id'
    | 'duplicate-id'
    | 'empty-expression'
    | 'duplicate-expression'
    | 'expression-too-long'
    | 'too-many-watches'
    | 'unknown-watch'
    | 'unknown-evaluation'
    | 'duplicate-evaluation'
    | 'missing-error-message'
    | 'no-active-frame'
    | 'invalid-entry';
  message: string;
  id?: string | undefined;
}

/** Caps: a watch list is a pinned handful, not a program. */
export const MAX_WATCH_EXPRESSIONS = 200;
export const MAX_WATCH_EXPRESSION_LENGTH = 2000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Validate a watch list; every problem is a named issue. */
export function validateWatchExpressions(watches: WatchExpression[]): WatchIssue[] {
  const issues: WatchIssue[] = [];
  if (watches.length > MAX_WATCH_EXPRESSIONS) {
    issues.push({
      code: 'too-many-watches',
      message: `Watch list has ${watches.length} expressions, cap is ${MAX_WATCH_EXPRESSIONS}`,
    });
  }
  const seenIds = new Set<string>();
  const seenExpressions = new Set<string>();
  for (const watch of watches) {
    if (!watch.id) {
      issues.push({ code: 'missing-id', message: 'Watch expression has no id' });
      continue;
    }
    if (seenIds.has(watch.id)) {
      issues.push({
        code: 'duplicate-id',
        message: `Duplicate watch id: ${watch.id}`,
        id: watch.id,
      });
    }
    seenIds.add(watch.id);
    const expression = watch.expression.trim();
    if (expression === '') {
      issues.push({
        code: 'empty-expression',
        message: `Watch ${watch.id} has an empty expression`,
        id: watch.id,
      });
      continue;
    }
    if (expression.length > MAX_WATCH_EXPRESSION_LENGTH) {
      issues.push({
        code: 'expression-too-long',
        message: `Watch ${watch.id} expression exceeds ${MAX_WATCH_EXPRESSION_LENGTH} characters`,
        id: watch.id,
      });
    }
    if (seenExpressions.has(expression)) {
      issues.push({
        code: 'duplicate-expression',
        message: `Duplicate watch expression: ${expression}`,
        id: watch.id,
      });
    }
    seenExpressions.add(expression);
  }
  return issues;
}

/**
 * Normalise a persisted/imported watch list. Entries may be plain
 * expression strings or `{ id, expression }` objects; unknown keys
 * are dropped, expressions trimmed, empty/duplicate/over-cap
 * entries dropped with a named issue. Missing ids are synthesised
 * deterministically (`watch-1`, `watch-2`, …) skipping ids in use,
 * so re-normalising a normalised list is a fixed point.
 */
export function normalizeWatchExpressions(raw: unknown): {
  watches: WatchExpression[];
  issues: WatchIssue[];
} {
  if (!Array.isArray(raw)) {
    return {
      watches: [],
      issues: [{ code: 'invalid-entry', message: 'Watch list must be an array' }],
    };
  }
  const issues: WatchIssue[] = [];
  const watches: WatchExpression[] = [];
  const seenIds = new Set<string>();
  const seenExpressions = new Set<string>();
  let synthesised = 0;
  const nextId = (): string => {
    do {
      synthesised += 1;
    } while (seenIds.has(`watch-${synthesised}`));
    return `watch-${synthesised}`;
  };
  for (const entry of raw) {
    const expression =
      typeof entry === 'string'
        ? entry.trim()
        : isRecord(entry) && typeof entry.expression === 'string'
          ? entry.expression.trim()
          : '';
    if (expression === '') {
      issues.push({
        code: isRecord(entry) || typeof entry === 'string' ? 'empty-expression' : 'invalid-entry',
        message: 'Watch entry has no expression and was dropped',
      });
      continue;
    }
    if (expression.length > MAX_WATCH_EXPRESSION_LENGTH) {
      issues.push({
        code: 'expression-too-long',
        message: `Watch expression exceeds ${MAX_WATCH_EXPRESSION_LENGTH} characters and was dropped: ${expression.slice(0, 40)}…`,
      });
      continue;
    }
    if (seenExpressions.has(expression)) {
      issues.push({
        code: 'duplicate-expression',
        message: `Duplicate watch expression dropped: ${expression}`,
      });
      continue;
    }
    if (watches.length >= MAX_WATCH_EXPRESSIONS) {
      issues.push({
        code: 'too-many-watches',
        message: `Watch list cap of ${MAX_WATCH_EXPRESSIONS} reached; further expressions dropped`,
      });
      break;
    }
    const rawId = isRecord(entry) && typeof entry.id === 'string' ? entry.id.trim() : '';
    let id = rawId;
    if (id !== '' && seenIds.has(id)) {
      issues.push({
        code: 'duplicate-id',
        message: `Duplicate watch id ${id} replaced with a fresh id`,
        id,
      });
      id = '';
    }
    if (id === '') id = nextId();
    seenIds.add(id);
    seenExpressions.add(expression);
    watches.push({ id, expression });
  }
  return { watches, issues };
}

export interface WatchListResult {
  watches: WatchExpression[];
  issues: WatchIssue[];
}

const unknownWatch = (id: string): WatchIssue => ({
  code: 'unknown-watch',
  message: `No watch expression with id: ${id}`,
  id,
});

/**
 * Append a watch expression. The caller supplies the id (the view
 * owns id minting); empty/duplicate expressions and duplicate ids
 * refuse with a named issue and leave the list unchanged.
 */
export function addWatchExpression(
  watches: WatchExpression[],
  watch: WatchExpression,
): WatchListResult {
  const candidate = { id: watch.id.trim(), expression: watch.expression.trim() };
  const issues = validateWatchExpressions([...watches, candidate]).filter(
    (issue) => issue.id === candidate.id || issue.code === 'too-many-watches',
  );
  if (!candidate.id) {
    issues.push({ code: 'missing-id', message: 'Watch expression has no id' });
  }
  return issues.length > 0 ? { watches, issues } : { watches: [...watches, candidate], issues };
}

/** Replace one watch's expression in place, keeping its position. */
export function editWatchExpression(
  watches: WatchExpression[],
  id: string,
  expression: string,
): WatchListResult {
  if (!watches.some((watch) => watch.id === id)) {
    return { watches, issues: [unknownWatch(id)] };
  }
  const next = watches.map((watch) =>
    watch.id === id ? { id, expression: expression.trim() } : watch,
  );
  const issues = validateWatchExpressions(next);
  return issues.length > 0 ? { watches, issues } : { watches: next, issues };
}

/** Remove one watch; unknown ids refuse by name. */
export function removeWatchExpression(watches: WatchExpression[], id: string): WatchListResult {
  if (!watches.some((watch) => watch.id === id)) {
    return { watches, issues: [unknownWatch(id)] };
  }
  return { watches: watches.filter((watch) => watch.id !== id), issues: [] };
}

/**
 * Move a watch to a new index (drag reorder in the section). The
 * target index clamps into range; unknown ids refuse by name.
 */
export function moveWatchExpression(
  watches: WatchExpression[],
  id: string,
  toIndex: number,
): WatchListResult {
  const from = watches.findIndex((watch) => watch.id === id);
  if (from === -1) return { watches, issues: [unknownWatch(id)] };
  if (!Number.isInteger(toIndex)) {
    return {
      watches,
      issues: [{ code: 'invalid-entry', message: `Move target is not an index: ${toIndex}`, id }],
    };
  }
  const next = [...watches];
  const [moved] = next.splice(from, 1) as [WatchExpression];
  next.splice(Math.min(Math.max(toIndex, 0), next.length), 0, moved);
  return { watches: next, issues: [] };
}

export interface WatchEvaluationRequest {
  id: string;
  expression: string;
  /** DAP evaluate context for the Watch section. */
  context: 'watch';
  frameId: number;
}

/**
 * The evaluation requests for the active stack frame, in list
 * order. With no active frame (not paused) there is nothing to
 * evaluate against: no requests, one named issue — never requests
 * the adapter would answer against the wrong frame.
 */
export function watchEvaluationRequests(
  watches: WatchExpression[],
  frameId: number | undefined,
): { requests: WatchEvaluationRequest[]; issues: WatchIssue[] } {
  if (frameId === undefined || !Number.isInteger(frameId)) {
    return {
      requests: [],
      issues:
        watches.length === 0
          ? []
          : [{ code: 'no-active-frame', message: 'No active stack frame to evaluate watches in' }],
    };
  }
  return {
    requests: watches.map((watch) => ({
      id: watch.id,
      expression: watch.expression,
      context: 'watch' as const,
      frameId,
    })),
    issues: [],
  };
}

/** One adapter answer for one watch (DAP evaluate result, adapted). */
export interface WatchEvaluation {
  id: string;
  status: 'value' | 'error' | 'unavailable';
  /** Display value when status is 'value'. */
  value?: string | undefined;
  /** Adapter-reported type, e.g. 'number', 'string', 'Object'. */
  type?: string | undefined;
  /** DAP variablesReference; > 0 means the value expands to children. */
  variablesReference?: number | undefined;
  /** Adapter error text when status is 'error'. */
  error?: string | undefined;
}

export interface WatchRow {
  id: string;
  expression: string;
  status: 'pending' | 'value' | 'error' | 'unavailable';
  /** Text the section shows after the expression; '' while pending. */
  displayValue: string;
  type?: string | undefined;
  /** True when the value has children the section can expand. */
  expandable: boolean;
  /** Value differs from the previous evaluation (VS Code highlights it). */
  changed: boolean;
}

/**
 * Join adapter evaluations onto the watch list as renderable rows,
 * in list order. Watches with no evaluation yet are `pending`;
 * evaluations naming unknown watches, duplicates, and errors with
 * no message are named issues (the first evaluation wins, an
 * unnamed error still renders as an error, never as a value).
 * `previous` rows drive the changed highlight: only a value that
 * differs from the previous value counts — first sight, errors and
 * unavailable results are not "changed".
 */
export function applyWatchEvaluations(
  watches: WatchExpression[],
  evaluations: WatchEvaluation[],
  previous: WatchRow[] = [],
): { rows: WatchRow[]; issues: WatchIssue[] } {
  const issues: WatchIssue[] = [];
  const byId = new Map<string, WatchEvaluation>();
  const known = new Set(watches.map((watch) => watch.id));
  for (const evaluation of evaluations) {
    if (!known.has(evaluation.id)) {
      issues.push({
        code: 'unknown-evaluation',
        message: `Evaluation for unknown watch: ${evaluation.id}`,
        id: evaluation.id,
      });
      continue;
    }
    if (byId.has(evaluation.id)) {
      issues.push({
        code: 'duplicate-evaluation',
        message: `Duplicate evaluation for watch: ${evaluation.id}`,
        id: evaluation.id,
      });
      continue;
    }
    byId.set(evaluation.id, evaluation);
  }
  const previousById = new Map(previous.map((row) => [row.id, row]));
  const rows = watches.map((watch): WatchRow => {
    const evaluation = byId.get(watch.id);
    if (!evaluation) {
      return {
        id: watch.id,
        expression: watch.expression,
        status: 'pending',
        displayValue: '',
        expandable: false,
        changed: false,
      };
    }
    if (evaluation.status === 'error') {
      const message = evaluation.error?.trim() ?? '';
      if (message === '') {
        issues.push({
          code: 'missing-error-message',
          message: `Watch ${watch.id} evaluation failed with no error message`,
          id: watch.id,
        });
      }
      return {
        id: watch.id,
        expression: watch.expression,
        status: 'error',
        displayValue: message === '' ? 'evaluation failed' : message,
        expandable: false,
        changed: false,
      };
    }
    if (evaluation.status === 'unavailable') {
      return {
        id: watch.id,
        expression: watch.expression,
        status: 'unavailable',
        displayValue: 'not available',
        expandable: false,
        changed: false,
      };
    }
    const displayValue = evaluation.value ?? '';
    const before = previousById.get(watch.id);
    return {
      id: watch.id,
      expression: watch.expression,
      status: 'value',
      displayValue,
      type: evaluation.type,
      expandable: (evaluation.variablesReference ?? 0) > 0,
      changed: before?.status === 'value' && before.displayValue !== displayValue,
    };
  });
  return { rows, issues };
}
