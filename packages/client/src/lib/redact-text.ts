import { isSensitiveQueryKey } from './is-sensitive-query-key';
import { MASK } from './video-privacy';

/**
 * Mask credential-shaped substrings inside free text (log lines,
 * errors): userinfo passwords, Authorization/api-key/cookie headers,
 * JSON and form/query credentials (including `;key=value` segments
 * and credentials nested in a redirect value). Plain fields stay.
 */
export function redactText(text: string): string {
  return (
    text
      .replace(/(\/\/[^/@\s:]+):[^/@\s]+@/g, `$1:${MASK}@`)
      // Cookie/Set-Cookie: every cookie value is a credential.
      .replace(
        /\b((?:set-)?cookie\s*:\s*)([^\n]*)/gi,
        (_match, prefix: string, value: string) =>
          prefix +
          value.replace(/([^=;\s]+)=([^;\s]*)/g, (_pair, name: string) => `${name}=${MASK}`),
      )
      // Authorization: Bearer/Basic keep their scheme, any other
      // scheme/value is masked whole (header value runs to line end).
      .replace(/\b(authorization\s*:\s*)([^\n]*)/gi, (_match, prefix: string, value: string) => {
        const scheme = /^(bearer|basic)\s+\S+(.*)$/i.exec(value);
        if (scheme) {
          const name = (scheme[1] ?? '').toLowerCase() === 'basic' ? 'Basic' : 'Bearer';
          return `${prefix}${name} ${MASK}${scheme[2] ?? ''}`;
        }
        return value.trim() ? `${prefix}${MASK}` : prefix;
      })
      .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, `$1 ${MASK}`)
      // JSON: "access_token":"…", "otp":123456 — quoted keys only, so
      // plain prose with colons is left to the header rule below.
      .replace(
        /"([^"\s]+)"(\s*:\s*)("[^"]*"|-?\d[\d.]*|true|false|null)/g,
        (match, key: string, colon: string, value: string) => {
          if (!isSensitiveQueryKey(key)) return match;
          return value.startsWith('"') ? `"${key}"${colon}"${MASK}"` : `"${key}"${colon}${MASK}`;
        },
      )
      // key=value in query/form text. Values stop at separators so a
      // credential nested after `?`/`;` (redirects, joined segments)
      // is matched on its own instead of being swallowed.
      .replace(
        /(^|[\s#?&;])([A-Za-z0-9._-]*)=([^\s&;?#,"'}]+)/g,
        (match, separator: string, key: string) =>
          key && isSensitiveQueryKey(key) ? `${separator}${key}=${MASK}` : match,
      )
      // Header-style `x-api-key: …` / `token: …` in prose. Quoted
      // (JSON) keys and the headers handled above are excluded.
      .replace(
        /(?<![\w"'-])([A-Za-z][A-Za-z0-9._-]*)\s*:\s*([^\s,;"'}]+)/g,
        (match, key: string) => {
          const normalised = key.toLowerCase().replace(/[-_.]/g, '');
          if (normalised === 'authorization' || normalised.endsWith('cookie')) return match;
          return isSensitiveQueryKey(key) ? `${key}: ${MASK}` : match;
        },
      )
  );
}
