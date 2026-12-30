import type { VectorLocale } from './i18n';

export function normalizeLocale(value: unknown): VectorLocale {
  if (typeof value !== 'string') return 'en';
  const base = value.toLowerCase().split(/[-_]/)[0];
  return base === 'cs' || base === 'sk' ? base : 'en';
}
