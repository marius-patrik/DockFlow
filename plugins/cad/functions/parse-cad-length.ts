import type { CadDisplayUnit } from '../cad-types';
import { cadLengthToMm } from './cad-length-to-mm';

/** Parse a typed length ("12.5", "1 1/2 in", "3cm", "2'") into mm. */
export function parseCadLength(input: string, fallbackUnit: CadDisplayUnit): number | null {
  const trimmed = input.trim().toLowerCase().replace(',', '.');
  if (!trimmed) return null;
  const unitMatch = trimmed.match(/(mm|cm|m|in|ft|"|')\s*$/);
  const unitToken = unitMatch?.[1];
  const unit: CadDisplayUnit =
    unitToken === '"'
      ? 'in'
      : unitToken === "'"
        ? 'ft'
        : ((unitToken as CadDisplayUnit) ?? fallbackUnit);
  const numeric = (unitMatch ? trimmed.slice(0, unitMatch.index) : trimmed).trim();
  const fraction = numeric.match(/^(-?\d+)?\s*(?:(\d+)\s*\/\s*(\d+))?$/);
  if (
    fraction &&
    (fraction[2] !== undefined || fraction[1] !== undefined) &&
    numeric.includes('/')
  ) {
    const whole = fraction[1] ? Number(fraction[1]) : 0;
    const denominator = Number(fraction[3]);
    if (!denominator) return null;
    const sign = whole < 0 ? -1 : 1;
    return cadLengthToMm(whole + sign * (Number(fraction[2]) / denominator), unit);
  }
  const value = Number(numeric);
  return Number.isFinite(value) ? cadLengthToMm(value, unit) : null;
}
