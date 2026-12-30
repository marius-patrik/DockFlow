/**
 * Debug exception info (VS Code parity §12, PLAN 48): the model
 * behind the exception widget shown when a session pauses on an
 * exception, plus the adapter-declared exception breakpoint filters
 * the Breakpoints section offers. Pure, shared client/server;
 * fetching `exceptionInfo` from a live adapter and rendering the
 * widget remain.
 *
 * Fail-closed with named issues: an exception report with no id, an
 * unknown break mode, a filter the adapter never declared, or a
 * condition on a filter that does not support one is reported,
 * never silently shown or armed. Inner-exception chains are capped
 * so a cyclic or runaway adapter payload cannot recurse forever.
 */

export type ExceptionBreakMode = 'never' | 'always' | 'unhandled' | 'userUnhandled';

export const EXCEPTION_BREAK_MODES: readonly ExceptionBreakMode[] = [
  'never',
  'always',
  'unhandled',
  'userUnhandled',
];

export interface ExceptionDetails {
  message?: string | undefined;
  typeName?: string | undefined;
  fullTypeName?: string | undefined;
  /** Expression the console/watch can evaluate to inspect the value. */
  evaluateName?: string | undefined;
  stackTrace?: string | undefined;
  innerExceptions: ExceptionDetails[];
}

export interface ExceptionInfo {
  exceptionId: string;
  description?: string | undefined;
  breakMode: ExceptionBreakMode;
  details?: ExceptionDetails | undefined;
}

export interface ExceptionIssue {
  code:
    | 'not-an-object'
    | 'missing-exception-id'
    | 'invalid-break-mode'
    | 'invalid-details'
    | 'inner-chain-truncated'
    | 'missing-filter-id'
    | 'duplicate-filter'
    | 'unknown-filter'
    | 'condition-unsupported'
    | 'empty-condition';
  message: string;
  id?: string | undefined;
}

const MAX_INNER_DEPTH = 10;
const MAX_STACK_LINES = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function parseDetails(
  raw: unknown,
  depth: number,
  issues: ExceptionIssue[],
): ExceptionDetails | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) {
    issues.push({ code: 'invalid-details', message: 'Exception details are not an object' });
    return undefined;
  }
  const inner: ExceptionDetails[] = [];
  const rawInner = raw.innerException;
  if (Array.isArray(rawInner)) {
    if (depth >= MAX_INNER_DEPTH && rawInner.length > 0) {
      issues.push({
        code: 'inner-chain-truncated',
        message: `Inner exception chain truncated at depth ${MAX_INNER_DEPTH}`,
      });
    } else {
      for (const entry of rawInner) {
        const parsed = parseDetails(entry, depth + 1, issues);
        if (parsed) inner.push(parsed);
      }
    }
  } else if (rawInner !== undefined) {
    issues.push({ code: 'invalid-details', message: 'innerException is not an array' });
  }
  return {
    message: optionalString(raw.message),
    typeName: optionalString(raw.typeName),
    fullTypeName: optionalString(raw.fullTypeName),
    evaluateName: optionalString(raw.evaluateName),
    stackTrace: optionalString(raw.stackTrace),
    innerExceptions: inner,
  };
}

/**
 * Parse a DAP `exceptionInfo` response body. Returns no info when
 * the payload cannot identify the exception; recoverable problems
 * (bad details, truncated inner chain) still yield info + issues.
 */
export function parseExceptionInfo(raw: unknown): {
  info: ExceptionInfo | undefined;
  issues: ExceptionIssue[];
} {
  const issues: ExceptionIssue[] = [];
  if (!isRecord(raw)) {
    return {
      info: undefined,
      issues: [{ code: 'not-an-object', message: 'Exception info is not an object' }],
    };
  }
  const exceptionId = optionalString(raw.exceptionId);
  if (!exceptionId) {
    issues.push({ code: 'missing-exception-id', message: 'Exception info has no exceptionId' });
  }
  let breakMode: ExceptionBreakMode = 'unhandled';
  if (raw.breakMode !== undefined) {
    if (
      typeof raw.breakMode === 'string' &&
      (EXCEPTION_BREAK_MODES as readonly string[]).includes(raw.breakMode)
    ) {
      breakMode = raw.breakMode as ExceptionBreakMode;
    } else {
      issues.push({
        code: 'invalid-break-mode',
        message: `Unknown exception break mode: ${String(raw.breakMode)}`,
      });
    }
  }
  const details = parseDetails(raw.details, 0, issues);
  if (!exceptionId) return { info: undefined, issues };
  return {
    info: {
      exceptionId,
      description: optionalString(raw.description),
      breakMode,
      details,
    },
    issues,
  };
}

export interface ExceptionChainRow {
  depth: number;
  /** Display label: full type name, else type name, else 'Exception'. */
  label: string;
  message?: string | undefined;
  evaluateName?: string | undefined;
}

/** Flatten the outer exception and its inner chain, outermost first. */
export function exceptionChainRows(info: ExceptionInfo): ExceptionChainRow[] {
  const rows: ExceptionChainRow[] = [
    {
      depth: 0,
      label: info.details?.fullTypeName ?? info.details?.typeName ?? info.exceptionId,
      message: info.details?.message ?? info.description,
      evaluateName: info.details?.evaluateName,
    },
  ];
  const walk = (details: ExceptionDetails, depth: number): void => {
    for (const inner of details.innerExceptions) {
      rows.push({
        depth,
        label: inner.fullTypeName ?? inner.typeName ?? 'Exception',
        message: inner.message,
        evaluateName: inner.evaluateName,
      });
      walk(inner, depth + 1);
    }
  };
  if (info.details) walk(info.details, 1);
  return rows;
}

/** Stack-trace text as trimmed non-empty lines, capped. */
export function exceptionStackLines(info: ExceptionInfo): string[] {
  const trace = info.details?.stackTrace;
  if (!trace) return [];
  return trace
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .slice(0, MAX_STACK_LINES);
}

export interface ExceptionWidgetModel {
  title: string;
  subtitle?: string | undefined;
  breakMode: ExceptionBreakMode;
  breakModeLabel: string;
  chain: ExceptionChainRow[];
  stackLines: string[];
  /** Present only when the adapter gave an expression to inspect. */
  evaluateName?: string | undefined;
  copyText: string;
}

const BREAK_MODE_LABELS: Record<ExceptionBreakMode, string> = {
  never: 'Never break',
  always: 'Break on all exceptions',
  unhandled: 'Break on unhandled exceptions',
  userUnhandled: 'Break on unhandled user-code exceptions',
};

export function exceptionWidgetModel(info: ExceptionInfo): ExceptionWidgetModel {
  const chain = exceptionChainRows(info);
  const stackLines = exceptionStackLines(info);
  const first = chain[0];
  const title = first?.label ?? info.exceptionId;
  const subtitle = first?.message;
  const copyLines = chain.map((row) =>
    row.message ? `${'  '.repeat(row.depth)}${row.label}: ${row.message}` : row.label,
  );
  return {
    title,
    subtitle,
    breakMode: info.breakMode,
    breakModeLabel: BREAK_MODE_LABELS[info.breakMode],
    chain,
    stackLines,
    evaluateName: info.details?.evaluateName,
    copyText: [...copyLines, ...stackLines].join('\n'),
  };
}

export interface ExceptionBreakDecision {
  action: 'break' | 'continue';
  reason:
    | 'mode-never'
    | 'mode-always'
    | 'unhandled'
    | 'handled'
    | 'user-unhandled'
    | 'not-user-code'
    | 'handled-unknown';
}

/**
 * Whether a thrown exception pauses under a break mode. Unknown
 * handled-ness fails closed to pausing (an unhandled crash must not
 * slip past), except under 'never', which is explicit.
 */
export function decideExceptionBreak(
  mode: ExceptionBreakMode,
  thrown: { handled?: boolean | undefined; userCode?: boolean | undefined },
): ExceptionBreakDecision {
  if (mode === 'never') return { action: 'continue', reason: 'mode-never' };
  if (mode === 'always') return { action: 'break', reason: 'mode-always' };
  if (thrown.handled === undefined) return { action: 'break', reason: 'handled-unknown' };
  if (thrown.handled) return { action: 'continue', reason: 'handled' };
  if (mode === 'unhandled') return { action: 'break', reason: 'unhandled' };
  return thrown.userCode === true
    ? { action: 'break', reason: 'user-unhandled' }
    : { action: 'continue', reason: 'not-user-code' };
}

/** One adapter-declared exception breakpoint filter (DAP capability). */
export interface ExceptionFilter {
  filter: string;
  label: string;
  description?: string | undefined;
  defaultEnabled: boolean;
  supportsCondition: boolean;
  conditionDescription?: string | undefined;
}

/** Parse `exceptionBreakpointFilters` from adapter capabilities. */
export function parseExceptionFilters(raw: unknown): {
  filters: ExceptionFilter[];
  issues: ExceptionIssue[];
} {
  const issues: ExceptionIssue[] = [];
  const filters: ExceptionFilter[] = [];
  if (raw === undefined) return { filters, issues };
  if (!Array.isArray(raw)) {
    return {
      filters,
      issues: [{ code: 'not-an-object', message: 'Exception filters are not an array' }],
    };
  }
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!isRecord(entry) || !optionalString(entry.filter)) {
      issues.push({ code: 'missing-filter-id', message: 'Exception filter has no filter id' });
      continue;
    }
    const filter = entry.filter as string;
    if (seen.has(filter)) {
      issues.push({
        code: 'duplicate-filter',
        message: `Duplicate exception filter: ${filter}`,
        id: filter,
      });
      continue;
    }
    seen.add(filter);
    filters.push({
      filter,
      label: optionalString(entry.label) ?? filter,
      description: optionalString(entry.description),
      defaultEnabled: entry.default === true,
      supportsCondition: entry.supportsCondition === true,
      conditionDescription: optionalString(entry.conditionDescription),
    });
  }
  return { filters, issues };
}

export interface ExceptionFilterSelection {
  filter: string;
  condition?: string | undefined;
}

/** The selection a fresh session starts with: adapter defaults only. */
export function defaultExceptionSelection(
  filters: readonly ExceptionFilter[],
): ExceptionFilterSelection[] {
  return filters.filter((entry) => entry.defaultEnabled).map((entry) => ({ filter: entry.filter }));
}

/**
 * Validate a user selection against the declared filters. Unknown
 * filters, duplicates, empty conditions and conditions on filters
 * that do not support them are named issues, never armed.
 */
export function validateExceptionSelection(
  filters: readonly ExceptionFilter[],
  selection: readonly ExceptionFilterSelection[],
): ExceptionIssue[] {
  const issues: ExceptionIssue[] = [];
  const declared = new Map(filters.map((entry) => [entry.filter, entry]));
  const seen = new Set<string>();
  for (const entry of selection) {
    const filter = declared.get(entry.filter);
    if (!filter) {
      issues.push({
        code: 'unknown-filter',
        message: `Exception filter not declared by adapter: ${entry.filter}`,
        id: entry.filter,
      });
      continue;
    }
    if (seen.has(entry.filter)) {
      issues.push({
        code: 'duplicate-filter',
        message: `Duplicate exception filter selection: ${entry.filter}`,
        id: entry.filter,
      });
    }
    seen.add(entry.filter);
    if (entry.condition !== undefined) {
      if (entry.condition.trim() === '') {
        issues.push({
          code: 'empty-condition',
          message: `Exception filter ${entry.filter} has an empty condition`,
          id: entry.filter,
        });
      } else if (!filter.supportsCondition) {
        issues.push({
          code: 'condition-unsupported',
          message: `Exception filter ${entry.filter} does not support a condition`,
          id: entry.filter,
        });
      }
    }
  }
  return issues;
}

/** Toggle one filter in a selection; unknown filters are refused. */
export function toggleExceptionFilter(
  filters: readonly ExceptionFilter[],
  selection: readonly ExceptionFilterSelection[],
  filterId: string,
): { selection: ExceptionFilterSelection[]; issues: ExceptionIssue[] } {
  if (!filters.some((entry) => entry.filter === filterId)) {
    return {
      selection: [...selection],
      issues: [
        {
          code: 'unknown-filter',
          message: `Exception filter not declared by adapter: ${filterId}`,
          id: filterId,
        },
      ],
    };
  }
  const existing = selection.some((entry) => entry.filter === filterId);
  return {
    selection: existing
      ? selection.filter((entry) => entry.filter !== filterId)
      : [...selection, { filter: filterId }],
    issues: [],
  };
}
