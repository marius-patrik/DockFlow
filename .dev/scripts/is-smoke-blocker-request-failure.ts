import { isApiUrl } from './is-api-url';

export function isSmokeBlockerRequestFailure(
  url: string,
  failure: string,
  origin: string,
): boolean {
  if (!url.startsWith(origin) && !isApiUrl(url)) return false;
  if (/ERR_ABORTED|ERR_BLOCKED_BY_CLIENT|NS_BINDING_ABORTED/i.test(failure)) return false;
  return true;
}
