import type { WishlistEntry } from './music-catalogue-depth';
import { parseWishlist } from './parse-wishlist';
import { wishlistKey } from './wishlist-key';

export function addToWishlist(
  entries: WishlistEntry[],
  entry: Omit<WishlistEntry, 'key' | 'addedAt'> & { addedAt?: number },
): { entries: WishlistEntry[]; added: boolean } {
  const key = wishlistKey(entry);
  if (entries.some((existing) => existing.key === key)) return { entries, added: false };
  return {
    entries: parseWishlist([{ ...entry, key, addedAt: entry.addedAt ?? Date.now() }, ...entries]),
    added: true,
  };
}
