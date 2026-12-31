import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

/** http(s) feed URL without embedded credentials, or null. */
export function normalizeFeedUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch (error) {
    ignoreCaughtError(
      'normalize feed url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
}
