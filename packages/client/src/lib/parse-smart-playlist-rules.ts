import {
  SMART_FIELDS,
  SMART_OPERATORS,
  type SmartField,
  type SmartLimitBy,
  type SmartOperator,
  type SmartPlaylistRules,
  type SmartRule,
} from './music-smart-playlist';

/** Validate/normalise untrusted rules JSON (DB, MCP input, import). */
export function parseSmartPlaylistRules(value: unknown): SmartPlaylistRules | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.rules) || raw.rules.length > 50) return null;
  const rules: SmartRule[] = [];
  for (const entry of raw.rules) {
    if (!entry || typeof entry !== 'object') return null;
    const rule = entry as Record<string, unknown>;
    if (!SMART_FIELDS.includes(rule.field as SmartField)) return null;
    if (!SMART_OPERATORS.includes(rule.operator as SmartOperator)) return null;
    if (!['string', 'number', 'boolean'].includes(typeof rule.value)) return null;
    rules.push({
      field: rule.field as SmartField,
      operator: rule.operator as SmartOperator,
      value: rule.value as string | number | boolean,
    });
  }
  const limit =
    typeof raw.limit === 'number' && Number.isFinite(raw.limit)
      ? Math.min(5000, Math.max(1, Math.floor(raw.limit)))
      : null;
  const limitBy = (['mostRecent', 'leastRecent', 'mostPlayed', 'random'] as const).includes(
    raw.limitBy as SmartLimitBy,
  )
    ? (raw.limitBy as SmartLimitBy)
    : 'mostRecent';
  return { match: raw.match === 'any' ? 'any' : 'all', rules, limit, limitBy };
}
