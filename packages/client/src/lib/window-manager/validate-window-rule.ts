import type { WindowRule, WindowRuleError } from './window-rules';

/**
 * Validate a rule draft from the editor (slice 3). `editingMatch` is
 * the match being edited, so keeping the same match is not a
 * duplicate; snap zones only apply to floating windows.
 */
export function validateWindowRule(
  rule: WindowRule,
  rules: WindowRule[],
  editingMatch?: string,
): WindowRuleError[] {
  const errors: WindowRuleError[] = [];
  const match = rule.match.trim();
  if (!match) errors.push('match-required');
  else if (match !== editingMatch && rules.some((entry) => entry.match === match)) {
    errors.push('match-duplicate');
  }
  if (rule.mode === 'tiled' && rule.snapZone) errors.push('snap-requires-floating');
  return errors;
}
