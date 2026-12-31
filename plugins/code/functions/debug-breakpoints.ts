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
