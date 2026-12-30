import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

/**
 * Page identity gate: https pages, plus http on localhost for local
 * development. Returns the parsed URL or null.
 */
export function trustedPageUrl(url: string): URL | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') return parsed;
    if (parsed.protocol === 'http:' && parsed.hostname === 'localhost') return parsed;
    return null;
  } catch (error) {
    ignoreCaughtError(
      'parse trusted page url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
}
