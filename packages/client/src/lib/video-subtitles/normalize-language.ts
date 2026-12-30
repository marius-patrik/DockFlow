import { LANGUAGE_ALIASES } from './part-01';

export function normalizeLanguage(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase().split(/[-_]/)[0]!;
  if (LANGUAGE_ALIASES[lower]) return LANGUAGE_ALIASES[lower];
  return /^[a-z]{2,3}$/.test(lower) ? lower : null;
}
