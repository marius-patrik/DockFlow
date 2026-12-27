/**
 * Localised percent (UX phase 20, §19): input is percent points
 * (42.5 means 42.5 %), rendered with Intl percent style so the
 * decimal separator and the space before "%" follow the locale
 * ("42.5%" en, "42,5 %" cs/sk) instead of `toFixed(1) + '%'`.
 * Non-finite input renders an em dash.
 */
export function formatPercentPoints(
  value: number,
  locale: string,
  fractionDigits = 1,
): string {
  if (!Number.isFinite(value)) return '—';
  const digits = Math.min(4, Math.max(0, Math.trunc(fractionDigits) || 0));
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value / 100);
}
