import { bcp47 } from './bcp47';
import type { VectorLocale } from './i18n';

export function formatNumber(value: number, locale: VectorLocale, fractionDigits = 2): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(bcp47(locale), {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}
