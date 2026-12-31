import { MATCH_RANK } from '@dockflow/plugin-keychain/functions/keychain-autofill';
import type { DecryptedItem } from '@dockflow/plugin-keychain/functions/keychain-types';
import { matchHost } from './match-host';

/** Login items that match a host, best match first, favourites first. */
export function matchLoginsForHost(items: DecryptedItem[], pageHost: string): DecryptedItem[] {
  return items
    .filter((item) => item.record.type === 'login' && !item.record.trashedAt)
    .map((item) => ({ item, match: matchHost(item.record.urls, pageHost) }))
    .filter(({ match }) => match !== 'none')
    .sort(
      (a, b) =>
        MATCH_RANK[a.match] - MATCH_RANK[b.match] ||
        Number(b.item.record.favourite) - Number(a.item.record.favourite) ||
        a.item.record.title.localeCompare(b.item.record.title),
    )
    .map(({ item }) => item);
}
