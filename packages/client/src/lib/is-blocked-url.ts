import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { isBlockedHostname } from './is-blocked-hostname';

/** True when the URL's hostname is blocked (unparseable URLs are not). */
export function isBlockedUrl(url: string, extra: readonly string[] = []): boolean {
  try {
    return isBlockedHostname(new URL(url).hostname, extra);
  } catch (error) {
    ignoreCaughtError(
      'check blocked url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return false;
  }
}
