import type { DocumentUnit } from './lifecycle';
import { unitToPoints } from './unit-to-points';

/** Parse "8.5", "8.5in", "21cm", "1'6\"" / "1ft 6in" into points. */
export function parseLength(input: string, fallbackUnit: DocumentUnit = 'pt'): number | null {
  const text = input.trim().toLowerCase();
  const feetInches = text.match(/^(-?[\d.]+)\s*(?:'|ft)\s*(-?[\d.]+)?\s*(?:"|in)?$/);
  if (feetInches) {
    const feet = Number(feetInches[1]);
    const inches = feetInches[2] ? Number(feetInches[2]) : 0;
    if (!Number.isFinite(feet) || !Number.isFinite(inches)) return null;
    return (feet * 12 + inches) * 72;
  }
  const match = text.match(/^(-?[\d.]+)\s*(pt|px|mm|cm|in|pica|pc)?$/);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const unit =
    (match[2] === 'pc' ? 'pica' : (match[2] as DocumentUnit | undefined)) ?? fallbackUnit;
  return unitToPoints(value, unit);
}
