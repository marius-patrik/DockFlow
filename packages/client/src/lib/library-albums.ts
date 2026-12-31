import { albumBaseTitle } from './album-base-title';
import { explicitBadge } from './explicit-badge';
import { foldEnrichmentText } from './fold-enrichment-text';
import type { EnrichmentTrack, LibraryAlbum } from './music-enrichment';
import { releaseVariantKind } from './release-variant-kind';

export function libraryAlbums(tracks: EnrichmentTrack[]): LibraryAlbum[] {
  const byKey = new Map<string, LibraryAlbum>();
  for (const track of tracks) {
    if (!track.album.trim()) continue;
    const artist = track.albumArtist.trim() || track.artist.trim();
    const key = `${foldEnrichmentText(artist)}|${foldEnrichmentText(track.album)}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.trackCount++;
      existing.trackIds.push(track.id);
      existing.artworkUrl ??= track.artworkUrl;
      if (existing.year === null) existing.year = track.year;
      continue;
    }
    byKey.set(key, {
      artist,
      album: track.album,
      baseTitle: albumBaseTitle(track.album),
      year: track.year,
      trackCount: 1,
      artworkUrl: track.artworkUrl,
      variant: releaseVariantKind(track.album),
      badge: explicitBadge('', track.album),
      trackIds: [track.id],
    });
  }
  return [...byKey.values()].sort(
    (a, b) => a.artist.localeCompare(b.artist) || (a.year ?? 0) - (b.year ?? 0),
  );
}
