import { UNIT_FACTORS } from './pcb-themes';

/** Parse "1.27 mm" / "50 mil" / "0,1 inch" / bare mm into millimetres. */
export function parseMeasurement(text: string): number | null {
  const match = /^\s*(-?\d+(?:[.,]\d+)?)\s*(mm|mil|inch|in|")?\s*$/i.exec(text);
  if (!match) return null;
  const value = Number.parseFloat(match[1]!.replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  const unit = (match[2] ?? 'mm').toLowerCase();
  if (unit === 'mil') return value / UNIT_FACTORS.mil;
  if (unit === 'inch' || unit === 'in' || unit === '"') return value / UNIT_FACTORS.inch;
  return value;
}
