import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

/** http(s) stream/homepage URLs only; embedded credentials are refused
 * (they would leak into logs, exports, and MCP results). */
export function normalizeRadioUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (!url.hostname) return null;
    return url.href;
  } catch (error) {
    ignoreCaughtError(
      'normalize radio url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
}
