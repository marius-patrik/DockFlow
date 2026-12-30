import { isSensitiveQueryKey } from './is-sensitive-query-key';
import { MASK } from './video-privacy';

export function redactParams(params: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams();
  for (const [key, value] of params.entries()) {
    out.append(key, isSensitiveQueryKey(key) ? MASK : value);
  }
  return out;
}
