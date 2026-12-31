import { type CadLocale, INTL_LOCALE } from './accessibility';

export function formatCadNumber(
  value: number,
  locale: CadLocale,
  options: { precision?: number; unit?: string } = {},
): string {
  const precision = Math.min(6, Math.max(0, options.precision ?? 2));
  const formatted = new Intl.NumberFormat(INTL_LOCALE[locale], {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(Number.isFinite(value) ? value : 0);
  return options.unit ? `${formatted} ${options.unit}` : formatted;
}
