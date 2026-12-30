import { LENGTH_RE } from './custom-rules-types';

export function parseRuleLength(text: string): number | null {
  const match = LENGTH_RE.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]);
  const unit = (match[2] ?? 'mm').toLowerCase();
  if (unit === 'mil') return value * 0.0254;
  if (unit === 'in') return value * 25.4;
  if (unit === 'um') return value / 1000;
  return value;
}
