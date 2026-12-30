import type { CadLocale } from './accessibility';

export function normalizeCadLocale(raw: string | null | undefined): CadLocale {
  const base = (raw ?? 'en').toLowerCase().split('-')[0];
  return base === 'cs' || base === 'sk' ? base : 'en';
}
