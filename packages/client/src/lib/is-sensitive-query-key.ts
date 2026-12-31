import { SENSITIVE_KEY_SUFFIXES, SENSITIVE_QUERY_KEYS } from './video-privacy';

/**
 * Sensitive query/fragment key test. Keys are normalised by dropping
 * '-'/ '_' / '.' and case, so `api-key`, `api_key`, `api.key` and
 * `apiKey` all match, and signed-URL parameters match by suffix
 * (`X-Amz-Signature`, `X-Amz-Security-Token`, `X-Goog-Signature`,
 * `auth_token`). A compound key that is exactly a sensitive suffix
 * (`secretKey`, `streamKey`, `signing_key`) is sensitive too; bare
 * `key` is not a suffix, so `monkey`/`keyboard` stay readable.
 */
export function isSensitiveQueryKey(key: string): boolean {
  const normalised = key.toLowerCase().replace(/[-_.]/g, '');
  if (SENSITIVE_QUERY_KEYS.has(normalised)) return true;
  return SENSITIVE_KEY_SUFFIXES.some((suffix) => normalised.endsWith(suffix));
}
