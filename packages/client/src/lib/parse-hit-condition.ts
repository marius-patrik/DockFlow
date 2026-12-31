import type { HitCountCondition } from '@dockflow/plugin-code/functions/debug-breakpoints';

/** Parse a VS Code hit-count condition; null when unparseable. */
export function parseHitCondition(text: string): HitCountCondition | null {
  const match = /^\s*(>=|<=|==|>|<|%)?\s*(\d+)\s*$/.exec(text);
  if (!match?.[2]) return null;
  const count = Number.parseInt(match[2], 10);
  if (!Number.isSafeInteger(count) || count < 1) return null;
  return { operator: (match[1] as HitCountCondition['operator']) ?? '>=', count };
}
