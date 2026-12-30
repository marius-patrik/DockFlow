import type {
  Breakpoint,
  BreakpointIssue,
} from '@dockflow/plugin-code/functions/debug-breakpoints';
import { parseHitCondition } from './parse-hit-condition';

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
