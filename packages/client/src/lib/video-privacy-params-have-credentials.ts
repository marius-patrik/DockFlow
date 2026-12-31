import { embeddedSegments } from './embedded-segments';
import { isSensitiveQueryKey } from './is-sensitive-query-key';

export function paramsHaveCredentials(params: URLSearchParams): boolean {
  for (const [key, value] of params.entries()) {
    if (isSensitiveQueryKey(key)) return true;
    // `a=1;token=abc` folds into one value; the hidden segment counts.
    if (
      embeddedSegments(value).some(
        (segment) => segment.key !== null && isSensitiveQueryKey(segment.key),
      )
    )
      return true;
  }
  return false;
}
