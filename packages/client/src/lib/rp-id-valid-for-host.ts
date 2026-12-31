import { isRegistrableHost } from './is-registrable-host';
import { normalizeHost } from './normalize-host';

/**
 * WebAuthn rpId binding: rpId equals the page host or is a
 * registrable-domain suffix of it, and rpId is itself registrable.
 */
export function rpIdValidForHost(rpId: string, pageHost: string): boolean {
  const rp = normalizeHost(rpId);
  const page = normalizeHost(pageHost);
  if (!rp || !page || !isRegistrableHost(rp)) return false;
  if (rp === 'localhost') return page === 'localhost';
  return page === rp || page.endsWith(`.${rp}`);
}
