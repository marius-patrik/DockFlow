import type { HostMatch } from '@dockflow/plugin-keychain/functions/keychain-bridge-validation';
import { isRegistrableHost } from './is-registrable-host';
import { normalizeHost } from './normalize-host';

/**
 * Autofill match: the item host equals the page host, or the page host
 * is a subdomain of the item host. Sibling subdomains, reverse
 * relations, and public-suffix item hosts stay unmatched.
 */
export function matchItemHostToPageHost(itemHost: string, pageHost: string): HostMatch {
  const item = normalizeHost(itemHost);
  const page = normalizeHost(pageHost);
  if (!item || !page || !isRegistrableHost(item)) return 'none';
  if (item === page) return 'exact';
  if (page.endsWith(`.${item}`)) return 'subdomain';
  return 'none';
}
