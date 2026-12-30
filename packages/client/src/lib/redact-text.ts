import { isSensitiveQueryKey } from './is-sensitive-query-key';
import { MASK } from './video-privacy';

/** Mask credential-shaped substrings inside free text (log lines, errors). */
export function redactText(text: string): string {
  return text
    .replace(/(\/\/[^/@\s:]+):[^/@\s]+@/g, `$1:${MASK}@`)
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, `$1 ${MASK}`)
    .replace(/([#?&]([^=\s&]+)=)[^&\s]+/g, (match, prefix: string, key: string) =>
      isSensitiveQueryKey(key) ? `${prefix}${MASK}` : match,
    );
}
