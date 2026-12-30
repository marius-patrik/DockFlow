import { UNIT_TO_PT, type VectorUnit } from './i18n';

/** Parses "12,5 mm", "12.5mm", "1 234,5 pt" — both separators, any locale. */
export function parseMeasurement(
  text: string,
  defaultUnit: VectorUnit = 'pt',
): { points: number; unit: VectorUnit; value: number } | null {
  if (typeof text !== 'string') return null;
  const match = text
    .trim()
    .replace(/[  ]/g, ' ')
    .match(/^([+-]?[\d\s.,]+)\s*(pt|mm|cm|in|px)?$/i);
  if (!match) return null;
  let numeric = (match[1] ?? '').replace(/\s/g, '');
  const lastComma = numeric.lastIndexOf(',');
  const lastDot = numeric.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    // Later separator is decimal, earlier is grouping.
    numeric =
      lastComma > lastDot
        ? numeric.replace(/\./g, '').replace(',', '.')
        : numeric.replace(/,/g, '');
  } else if (lastComma >= 0) {
    numeric = numeric.replace(',', '.');
  }
  const value = Number(numeric);
  if (!Number.isFinite(value)) return null;
  const unit = (match[2]?.toLowerCase() as VectorUnit | undefined) ?? defaultUnit;
  return { points: value * UNIT_TO_PT[unit], unit, value };
}
