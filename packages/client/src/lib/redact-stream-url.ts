import { redactText } from './redact-text';
import { MASK } from './video-privacy';
import { fragmentParams } from './video-privacy-fragment-params';
import { parseUrl } from './video-privacy-parse-url';
import { redactParams } from './video-privacy-redact-params';

/**
 * Mask credentials in a stream URL for display, history and logs:
 * userinfo password and sensitive query/fragment values become the
 * mask. The username stays (it identifies the account, it is not a
 * secret); scheme/host/path stay so the entry remains recognisable.
 * Duplicate parameters are preserved. Junk input gets
 * credential-shaped substrings masked in place.
 */
export function redactStreamUrl(input: string): string {
  const trimmed = input.trim();
  const url = parseUrl(trimmed);
  if (!url) return redactText(trimmed);
  if (url.password) url.password = MASK;
  const query = redactParams(url.searchParams).toString();
  url.search = query ? `?${query}` : '';
  const fragment = fragmentParams(url.hash);
  if (fragment) url.hash = redactParams(fragment).toString();
  return url.toString();
}
