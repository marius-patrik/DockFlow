/**
 * Debug breakpoints (VS Code parity §12, PLAN 80): the breakpoint
 * model behind the Run and Debug view — line, conditional, hit-count,
 * logpoint, function, exception and data breakpoints — plus the
 * decision of whether a hit actually pauses. Pure, shared
 * client/server; wiring hits to a debug adapter and the breakpoints
 * view remain.
 *
 * Fail-closed with named issues: a breakpoint with no location, an
 * unparseable hit-count condition, a logpoint with no message or an
 * exception breakpoint with no filter is reported, never silently
 * armed. A hit pauses only when the breakpoint is enabled, its
 * condition (evaluated by the adapter, passed in) holds and its
 * hit-count condition is met; logpoints never pause, they render.
 */

export type BreakpointKind = 'line' | 'function' | 'exception' | 'data';

export interface Breakpoint {
  id: string;
  kind: BreakpointKind;
  enabled: boolean;
  /** Line breakpoints: source path + 1-based line. */
  source?: string | undefined;
  line?: number | undefined;
  column?: number | undefined;
  /** Function breakpoints: the function name to break on entry. */
  functionName?: string | undefined;
  /** Exception breakpoints: adapter filter ids, e.g. 'uncaught'. */
  exceptionFilters?: string[] | undefined;
  /** Data breakpoints: the variable/expression watched for writes. */
  dataId?: string | undefined;
  /** Conditional breakpoint expression, evaluated by the adapter. */
  condition?: string | undefined;
  /** Hit-count condition: '>= 10', '> 3', '== 5', '< 2', '% 4', '10'. */
  hitCondition?: string | undefined;
  /** Logpoint message; `{expression}` placeholders interpolate. */
  logMessage?: string | undefined;
}

export interface BreakpointIssue {
  code:
    | 'missing-id'
    | 'duplicate-id'
    | 'missing-location'
    | 'invalid-line'
    | 'missing-function-name'
    | 'missing-exception-filter'
    | 'missing-data-id'
    | 'invalid-hit-condition'
    | 'empty-log-message';
  message: string;
  id?: string | undefined;
}

export interface HitCountCondition {
  operator: '>=' | '>' | '==' | '<' | '<=' | '%';
  count: number;
}

/** Parse a VS Code hit-count condition; null when unparseable. */
export function parseHitCondition(text: string): HitCountCondition | null {
  const match = /^\s*(>=|<=|==|>|<|%)?\s*(\d+)\s*$/.exec(text);
  if (!match?.[2]) return null;
  const count = Number.parseInt(match[2], 10);
  if (!Number.isSafeInteger(count) || count < 1) return null;
  return { operator: (match[1] as HitCountCondition['operator']) ?? '>=', count };
}

/** Whether the nth hit (1-based) satisfies a hit-count condition. */
export function hitConditionMet(condition: HitCountCondition, hits: number): boolean {
  switch (condition.operator) {
    case '>=':
      return hits >= condition.count;
    case '>':
      return hits > condition.count;
    case '==':
      return hits === condition.count;
    case '<':
      return hits < condition.count;
    case '<=':
      return hits <= condition.count;
    case '%':
      return hits % condition.count === 0;
  }
}

/** Validate a breakpoint set; every problem is a named issue. */
export function validateBreakpoints(breakpoints: Breakpoint[]): BreakpointIssue[] {
  const issues: BreakpointIssue[] = [];
  const seen = new Set<string>();
  for (const bp of breakpoints) {
    if (!bp.id) {
      issues.push({ code: 'missing-id', message: 'Breakpoint has no id' });
      continue;
    }
    if (seen.has(bp.id)) {
      issues.push({
        code: 'duplicate-id',
        message: `Duplicate breakpoint id: ${bp.id}`,
        id: bp.id,
      });
    }
    seen.add(bp.id);
    if (bp.kind === 'line') {
      if (!bp.source) {
        issues.push({
          code: 'missing-location',
          message: `Line breakpoint ${bp.id} has no source`,
          id: bp.id,
        });
      }
      if (bp.line === undefined || !Number.isInteger(bp.line) || bp.line < 1) {
        issues.push({
          code: 'invalid-line',
          message: `Line breakpoint ${bp.id} has no valid 1-based line`,
          id: bp.id,
        });
      }
    }
    if (bp.kind === 'function' && !bp.functionName) {
      issues.push({
        code: 'missing-function-name',
        message: `Function breakpoint ${bp.id} has no function name`,
        id: bp.id,
      });
    }
    if (bp.kind === 'exception' && (!bp.exceptionFilters || bp.exceptionFilters.length === 0)) {
      issues.push({
        code: 'missing-exception-filter',
        message: `Exception breakpoint ${bp.id} has no filter`,
        id: bp.id,
      });
    }
    if (bp.kind === 'data' && !bp.dataId) {
      issues.push({
        code: 'missing-data-id',
        message: `Data breakpoint ${bp.id} watches nothing`,
        id: bp.id,
      });
    }
    if (bp.hitCondition !== undefined && parseHitCondition(bp.hitCondition) === null) {
      issues.push({
        code: 'invalid-hit-condition',
        message: `Breakpoint ${bp.id} hit condition does not parse: ${bp.hitCondition}`,
        id: bp.id,
      });
    }
    if (bp.logMessage !== undefined && bp.logMessage.trim() === '') {
      issues.push({
        code: 'empty-log-message',
        message: `Logpoint ${bp.id} has an empty message`,
        id: bp.id,
      });
    }
  }
  return issues;
}

export interface BreakpointHit {
  /** 1-based number of times this breakpoint has been hit, this hit included. */
  hits: number;
  /** Adapter-evaluated condition result; required when a condition is set. */
  conditionResult?: boolean | undefined;
}

export type HitDecision =
  | { action: 'pause' }
  | { action: 'log'; message: string }
  | {
      action: 'ignore';
      reason:
        | 'disabled'
        | 'condition-false'
        | 'condition-unevaluated'
        | 'hit-count'
        | 'invalid-hit-condition';
    };

/**
 * Decide what a hit does. Logpoints render instead of pausing;
 * a set condition with no adapter result never pauses (fail-closed).
 */
export function decideBreakpointHit(
  bp: Breakpoint,
  hit: BreakpointHit,
  values: Record<string, string> = {},
): HitDecision {
  if (!bp.enabled) return { action: 'ignore', reason: 'disabled' };
  if (bp.condition !== undefined) {
    if (hit.conditionResult === undefined) {
      return { action: 'ignore', reason: 'condition-unevaluated' };
    }
    if (!hit.conditionResult) return { action: 'ignore', reason: 'condition-false' };
  }
  if (bp.hitCondition !== undefined) {
    const parsed = parseHitCondition(bp.hitCondition);
    if (parsed === null) return { action: 'ignore', reason: 'invalid-hit-condition' };
    if (!hitConditionMet(parsed, hit.hits)) return { action: 'ignore', reason: 'hit-count' };
  }
  if (bp.logMessage !== undefined) {
    return { action: 'log', message: renderLogMessage(bp.logMessage, values) };
  }
  return { action: 'pause' };
}

/** Interpolate `{expression}` placeholders; unknown names stay literal. */
export function renderLogMessage(message: string, values: Record<string, string>): string {
  return message.replace(/\{([^{}]+)\}/g, (whole, name: string) =>
    Object.hasOwn(values, name.trim()) ? (values[name.trim()] ?? whole) : whole,
  );
}

/** Enabled breakpoints grouped for the Run and Debug view sections. */
export function breakpointSections(
  breakpoints: Breakpoint[],
): Record<BreakpointKind, Breakpoint[]> {
  const sections: Record<BreakpointKind, Breakpoint[]> = {
    line: [],
    function: [],
    exception: [],
    data: [],
  };
  for (const bp of breakpoints) sections[bp.kind].push(bp);
  for (const kind of Object.keys(sections) as BreakpointKind[]) {
    sections[kind].sort(
      (a, b) =>
        (a.source ?? a.functionName ?? a.id).localeCompare(b.source ?? b.functionName ?? b.id) ||
        (a.line ?? 0) - (b.line ?? 0),
    );
  }
  return sections;
}
