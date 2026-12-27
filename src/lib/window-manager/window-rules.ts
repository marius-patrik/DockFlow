import type { SnapZone } from './window-types';

/**
 * Window rules (docs/plans/desktop-tiling.md slice 2): general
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

const SNAP_ZONES: SnapZone[] = [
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
