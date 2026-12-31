import type { HitCountCondition } from '@dockflow/plugin-code/functions/debug-breakpoints';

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
