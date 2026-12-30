import type { LengthUnit } from './board-setup';

/** Parse a per-field length: `0.2mm`, `8mil`, `0.01in`, `0.01"`, bare = fallback unit. */
export function parseLengthMm(text: string, fallbackUnit: LengthUnit = 'mm'): number {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*(mm|mil|in|inch|")?\s*$/i.exec(text);
  if (!match) throw new Error(`Cannot parse length "${text}" (use e.g. 0.2mm, 8mil, 0.01in)`);
  const value = Number(match[1]);
  const unit = (match[2]?.toLowerCase() ?? fallbackUnit) as string;
  if (unit === 'mil') return value * 0.0254;
  if (unit === 'in' || unit === 'inch' || unit === '"') return value * 25.4;
  return value;
}
