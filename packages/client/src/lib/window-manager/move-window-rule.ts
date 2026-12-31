import type { WindowRule } from './window-rules';

/** Move a rule one step (declaration order breaks specificity ties). */
export function moveWindowRule(rules: WindowRule[], match: string, delta: -1 | 1): WindowRule[] {
  const index = rules.findIndex((entry) => entry.match === match);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= rules.length) return rules;
  const next = [...rules];
  const current = next[index];
  const replacement = next[target];
  if (!current || !replacement) return rules;
  next[index] = replacement;
  next[target] = current;
  return next;
}
