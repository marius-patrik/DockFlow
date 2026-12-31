import type { WishlistEntry, WishlistStatusEntry } from './music-catalogue-depth';
import { wishlistKey } from './wishlist-key';

export function wishlistStatus(
  entries: WishlistEntry[],
  library: { id: number; title: string; artist: string; isrc?: string | null }[],
): {
  entries: WishlistStatusEntry[];
  owned: number;
  wanted: number;
  newlyAvailable: WishlistStatusEntry[];
} {
  const byIsrc = new Map<string, number>();
  const byFolded = new Map<string, number>();
  for (const track of library) {
    if (track.isrc?.trim()) byIsrc.set(track.isrc.trim().toUpperCase(), track.id);
    byFolded.set(wishlistKey({ title: track.title, artist: track.artist }), track.id);
  }
  const resolved = entries.map((entry) => {
    const ownedTrackId =
      (entry.isrc ? byIsrc.get(entry.isrc.toUpperCase()) : undefined) ??
      byFolded.get(wishlistKey({ title: entry.title, artist: entry.artist })) ??
      null;
    return {
      ...entry,
      state: ownedTrackId !== null ? ('owned' as const) : ('wanted' as const),
      ownedTrackId,
    };
  });
  return {
    entries: resolved,
    owned: resolved.filter((entry) => entry.state === 'owned').length,
    wanted: resolved.filter((entry) => entry.state === 'wanted').length,
    newlyAvailable: resolved.filter((entry) => entry.state === 'owned'),
  };
}
