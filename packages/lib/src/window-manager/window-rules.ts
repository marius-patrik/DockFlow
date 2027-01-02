import type { SnapZone } from './window-types';

/**
 * Window rules (.agents/requirements/desktop-tiling.md slice 2): general
 * customisation data deciding how a panel opens — floating or tiled,
 * optionally snapped, always-on-top, or on a named workspace. Rules
 * are matched by panel id pattern: exact id, or a glob where `*`
 * matches any run (e.g. `editor:*`, `browser:*`). The most specific
 * match wins (exact beats glob; longer literal part beats shorter;
 * ties keep declaration order), so a broad rule can be overridden
 * per panel.
 */
export interface WindowRule {
  /** Panel id or glob pattern (`*` = any run of characters). */
  match: string;
  mode: 'floating' | 'tiled';
  snapZone?: SnapZone;
  alwaysOnTop?: boolean;
  /** Workspace slot id the panel belongs on. */
  workspaceId?: string;
}

export const SNAP_ZONES: SnapZone[] = [
  'left-half',
  'right-half',
  'top-half',
  'bottom-half',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'full',
];

export function isSnapZone(value: unknown): value is SnapZone {
  return typeof value === 'string' && (SNAP_ZONES as string[]).includes(value);
}

export function ruleMatchesPanel(rule: WindowRule, panelId: string): boolean {
  if (!rule.match.includes('*')) return rule.match === panelId;
  const escaped = rule.match
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${escaped}$`).test(panelId);
}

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

/** Parse persisted rules defensively; junk entries drop out. */
export function parseWindowRules(value: unknown): WindowRule[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): WindowRule[] => {
    if (!entry || typeof entry !== 'object') return [];
    const raw = entry as Record<string, unknown>;
    if (typeof raw.match !== 'string' || raw.match.length === 0) return [];
    if (raw.mode !== 'floating' && raw.mode !== 'tiled') return [];
    return [
      {
        match: raw.match,
        mode: raw.mode,
        ...(isSnapZone(raw.snapZone) ? { snapZone: raw.snapZone } : {}),
        ...(raw.alwaysOnTop === true ? { alwaysOnTop: true } : {}),
        ...(typeof raw.workspaceId === 'string' ? { workspaceId: raw.workspaceId } : {}),
      },
    ];
  });
}

/** Insert or replace the rule for `rule.match`, preserving order. */
export function upsertWindowRule(rules: WindowRule[], rule: WindowRule): WindowRule[] {
  const index = rules.findIndex((entry) => entry.match === rule.match);
  if (index < 0) return [...rules, rule];
  return rules.map((entry, i) => (i === index ? rule : entry));
}

export type WindowRuleError = 'match-required' | 'match-duplicate' | 'snap-requires-floating';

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
