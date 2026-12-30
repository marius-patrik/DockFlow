import { normalizeWindowRule } from './normalize-window-rule';
import { upsertWindowRule } from './upsert-window-rule';
import type { WindowRule } from './window-rules';

/** Replace the rule identified by `originalMatch`, preserving position. */
export function replaceWindowRule(
  rules: WindowRule[],
  originalMatch: string,
  rule: WindowRule,
): WindowRule[] {
  const next = normalizeWindowRule(rule);
  if (!rules.some((entry) => entry.match === originalMatch)) return upsertWindowRule(rules, next);
  return rules.map((entry) => (entry.match === originalMatch ? next : entry));
}
