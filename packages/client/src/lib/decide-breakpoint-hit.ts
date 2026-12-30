import type {
  Breakpoint,
  BreakpointHit,
  HitDecision,
} from '@dockflow/plugin-code/functions/debug-breakpoints';
import { hitConditionMet } from './hit-condition-met';
import { parseHitCondition } from './parse-hit-condition';
import { renderLogMessage } from './render-log-message';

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
