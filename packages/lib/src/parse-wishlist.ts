import type { WishlistEntry } from '@dockflow/lib/music-catalogue-depth';
import { asArray } from '@dockflow/lib/music-catalogue-depth-as-array';
import { asNumber } from '@dockflow/lib/music-catalogue-depth-as-number';
import { asRecord } from '@dockflow/lib/music-catalogue-depth-as-record';
import { asString } from '@dockflow/lib/music-catalogue-depth-as-string';
import { wishlistKey } from '@dockflow/lib/wishlist-key';

export function parseWishlist(raw: unknown): WishlistEntry[] {
  const entries: WishlistEntry[] = [];
  const seen = new Set<string>();
  for (const item of asArray(raw)) {
    const record = asRecord(item);
    const title = asString(record.title).trim();
    const artist = asString(record.artist).trim();
    if (!title) continue;
    const isrc = asString(record.isrc) || null;
    const key = wishlistKey({ title, artist, isrc });
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      key,
      title,
      artist,
      album: asString(record.album),
      isrc,
      providers: asArray(record.providers).map(asString).filter(Boolean),
      externalRefs: asArray(record.externalRefs)
        .map((ref) => {
          const r = asRecord(ref);
          return { provider: asString(r.provider), id: asString(r.id), url: asString(r.url) };
        })
        .filter((ref) => ref.provider),
      addedAt: asNumber(record.addedAt) ?? 0,
      note: asString(record.note),
    });
  }
  return entries.sort((a, b) => b.addedAt - a.addedAt);
}
