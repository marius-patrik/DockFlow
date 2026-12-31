import type { HostMatch } from '@dockflow/plugin-keychain/functions/keychain-bridge-validation';
import { hostOf } from './host-of';
import { matchItemHostToPageHost } from './match-item-host-to-page-host';

/** How well an item URL matches the page host (best URL wins). */
export function matchHost(urls: string[], pageHost: string): HostMatch {
  let best: HostMatch = 'none';
  for (const url of urls) {
    const itemHost = hostOf(url);
    if (!itemHost) continue;
    const match = matchItemHostToPageHost(itemHost, pageHost);
    if (match === 'exact') return 'exact';
    if (match === 'subdomain') best = 'subdomain';
  }
  return best;
}
