import type { WindowRule } from './window-rules';

/** Insert or replace the rule for `rule.match`, preserving order. */
export function upsertWindowRule(rules: WindowRule[], rule: WindowRule): WindowRule[] {
  const index = rules.findIndex((entry) => entry.match === rule.match);
  if (index < 0) return [...rules, rule];
  return rules.map((entry, i) => (i === index ? rule : entry));
}
