import type { WindowRule } from './window-rules';

/** Normalise a draft for storage: trim match, drop inapplicable fields. */
export function normalizeWindowRule(rule: WindowRule): WindowRule {
  return {
    match: rule.match.trim(),
    mode: rule.mode,
    ...(rule.mode === 'floating' && rule.snapZone ? { snapZone: rule.snapZone } : {}),
    ...(rule.alwaysOnTop ? { alwaysOnTop: true } : {}),
    ...(rule.workspaceId ? { workspaceId: rule.workspaceId } : {}),
  };
}
