export function parseRuleParamValue(raw: string): number | null {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*(mm|mil|inch|in)?\s*$/i.exec(raw);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = (match[2] ?? 'mm').toLowerCase();
  if (unit === 'mil') return value * 0.0254;
  if (unit === 'inch' || unit === 'in') return value * 25.4;
  return value;
}
