import { formatNumber } from './format-number';
import { UNIT_TO_PT, type VectorLocale, type VectorUnit } from './i18n';

export function formatMeasurement(points: number, unit: VectorUnit, locale: VectorLocale): string {
  const value = points / UNIT_TO_PT[unit];
  const gap = locale === 'en' ? ' ' : ' ';
  return `${formatNumber(value, locale)}${gap}${unit}`;
}
