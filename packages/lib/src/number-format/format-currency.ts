import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * Localised currency (UX §19): Intl currency style in the app
 * locale — symbol placement, grouping and decimal separator follow
 * the locale (1 234,50 Kč cs, €1,234.50 en). Amount is major units;
 * non-finite input or an unknown currency code renders an em dash
 * rather than throwing inside a sentence.
 */
export function formatCurrency(amount: number, currency: string, locale: string): string {
  if (!Number.isFinite(amount) || !/^[A-Za-z]{3}$/.test(currency)) return '—';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(amount);
  } catch (error) {
    ignoreCaughtError(
      'format currency',
      error,
      'an unknown currency or locale renders an em dash instead of throwing',
    );
    return '—';
  }
}
