import type { WindowRule } from './window-rules';

export function ruleMatchesPanel(rule: WindowRule, panelId: string): boolean {
  if (!rule.match.includes('*')) return rule.match === panelId;
  const escaped = rule.match
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${escaped}$`).test(panelId);
}
