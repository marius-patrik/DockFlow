import { ruleMatchesPanel } from './rule-matches-panel';
import type { WindowRule } from './window-rules';

function specificity(rule: WindowRule): number {
  const literal = rule.match.replaceAll('*', '').length;
  return rule.match.includes('*') ? literal : literal + 1000;
}

/** The rule governing `panelId`, or null when no rule matches. */
export function matchWindowRule(rules: WindowRule[], panelId: string): WindowRule | null {
  let best: WindowRule | null = null;
  for (const rule of rules) {
    if (!ruleMatchesPanel(rule, panelId)) continue;
    if (!best || specificity(rule) > specificity(best)) best = rule;
  }
  return best;
}
