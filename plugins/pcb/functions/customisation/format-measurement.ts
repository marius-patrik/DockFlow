import { type MeasurementUnit, UNIT_FACTORS } from './pcb-themes';

/**
 * Format a millimetre measurement in the chosen unit with the
 * account locale's number formatting (grouping + decimal separator).
 */
export function formatMeasurement(
  mm: number,
  unit: MeasurementUnit,
  locale: string,
  decimals = 2,
): string {
  if (!Number.isFinite(mm)) return '—';
  const value = mm * UNIT_FACTORS[unit];
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  return `${formatted} ${unit}`;
}
