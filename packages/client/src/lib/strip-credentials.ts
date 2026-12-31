import { embeddedSegments } from './embedded-segments';
import { isSensitiveQueryKey } from './is-sensitive-query-key';

/**
 * Strip credentials from a URL-like source identity: userinfo and
 * sensitive query/fragment parameters (signed-URL/token parameters
 * included) are removed, plain parameters and fragment markers
 * (`#t=30`) stay. Works for absolute URLs and relative paths.
 * Credential-free sources return byte-identical — no normalisation —
 * so per-file state keys and plain playlist entries never churn.
 */
export function stripCredentials(source: string): string {
  const decodeKey = (raw: string): string => {
    try {
      return decodeURIComponent(raw.replace(/\+/g, ' '));
    } catch {
      return raw;
    }
  };
  // Filter one `a=1&token=x` parameter string; null when nothing was
  // stripped, so callers can keep the original bytes.
  const stripParams = (params: string): string | null => {
    let changed = false;
    const kept: string[] = [];
    for (const pair of params.split('&')) {
      const eq = pair.indexOf('=');
      const key = eq >= 0 ? pair.slice(0, eq) : pair;
      if (key && isSensitiveQueryKey(decodeKey(key))) {
        changed = true;
        continue;
      }
      const value = eq >= 0 ? pair.slice(eq + 1) : '';
      const segments = embeddedSegments(value);
      if (
        segments.some(
          (segment) => segment.key !== null && isSensitiveQueryKey(decodeKey(segment.key)),
        )
      ) {
        changed = true;
        const rest = segments
          .filter((segment) => segment.key === null || !isSensitiveQueryKey(decodeKey(segment.key)))
          .map((segment) => segment.text)
          .join(';');
        let encoded = rest;
        try {
          encoded = encodeURIComponent(decodeURIComponent(rest));
        } catch {
          encoded = encodeURIComponent(rest);
        }
        kept.push(`${key}=${encoded}`);
        continue;
      }
      kept.push(pair);
    }
    return changed ? kept.join('&') : null;
  };

  let rest = source.replace(/^([a-z][a-z0-9+.-]*:\/\/|\/\/)[^/@\s]+@/i, '$1');
  let changed = rest !== source;

  const hashIndex = rest.indexOf('#');
  const fragment = hashIndex >= 0 ? rest.slice(hashIndex + 1) : null;
  const beforeFragment = hashIndex >= 0 ? rest.slice(0, hashIndex) : rest;
  const queryIndex = beforeFragment.indexOf('?');
  const base = queryIndex >= 0 ? beforeFragment.slice(0, queryIndex) : beforeFragment;
  const query = queryIndex >= 0 ? beforeFragment.slice(queryIndex + 1) : null;

  let nextQuery = query;
  if (query) {
    const stripped = stripParams(query);
    if (stripped !== null) {
      changed = true;
      nextQuery = stripped;
    }
  }
  let nextFragment = fragment;
  if (fragment?.includes('=')) {
    const stripped = stripParams(fragment);
    if (stripped !== null) {
      changed = true;
      nextFragment = stripped;
    }
  }
  if (!changed) return source;
  rest = base;
  if (nextQuery) rest += `?${nextQuery}`;
  if (nextFragment) rest += `#${nextFragment}`;
  return rest;
}
