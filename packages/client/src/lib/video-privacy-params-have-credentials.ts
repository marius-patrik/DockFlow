import { isSensitiveQueryKey } from './is-sensitive-query-key';

export function paramsHaveCredentials(params: URLSearchParams): boolean {
  for (const key of params.keys()) if (isSensitiveQueryKey(key)) return true;
  return false;
}
