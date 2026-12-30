import { SENSITIVE_KEY_SUFFIXES, SENSITIVE_QUERY_KEYS } from './video-privacy';

/**
 * Sensitive query/fragment key test. Keys are normalised by dropping
 * '-'/'_' and case, so `api-key`, `api_key` and `apiKey` all match, and
 * signed-URL parameters match by suffix (`X-Amz-Signature`,
 * `X-Amz-Security-Token`, `X-Goog-Signature`, `auth_token`).
 */
export function isSensitiveQueryKey(key: string): boolean {
  const normalised = key.toLowerCase().replace(/[-_]/g, '');
  if (SENSITIVE_QUERY_KEYS.has(normalised)) return true;
  return SENSITIVE_KEY_SUFFIXES.some(
    (suffix) => normalised.length > suffix.length && normalised.endsWith(suffix),
  );
}
