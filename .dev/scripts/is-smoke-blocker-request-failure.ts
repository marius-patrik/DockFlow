export function isSmokeBlockerRequestFailure(
  url: string,
  failure: string,
  origin: string,
): boolean {
  if (!url.startsWith(origin)) return false;
  if (/ERR_ABORTED|ERR_BLOCKED_BY_CLIENT|NS_BINDING_ABORTED/i.test(failure)) return false;
  return true;
}
