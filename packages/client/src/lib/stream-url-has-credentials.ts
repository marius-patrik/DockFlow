import { isSensitiveQueryKey } from './is-sensitive-query-key';
import { fragmentParams } from './video-privacy-fragment-params';
import { paramsHaveCredentials } from './video-privacy-params-have-credentials';
import { parseUrl } from './video-privacy-parse-url';

/** True when the URL carries userinfo password or a sensitive query/fragment value. */
export function streamUrlHasCredentials(input: string): boolean {
  const url = parseUrl(input);
  if (!url)
    return (
      /\/\/[^/@\s]+:[^/@\s]+@/.test(input) ||
      (/[#?&][^=\s&]+=[^&\s]+/.test(input) &&
        [...input.matchAll(/[#?&]([^=\s&]+)=/g)].some((m) => isSensitiveQueryKey(m[1] ?? '')))
    );
  if (url.password) return true;
  if (paramsHaveCredentials(url.searchParams)) return true;
  const fragment = fragmentParams(url.hash);
  return fragment !== null && paramsHaveCredentials(fragment);
}
