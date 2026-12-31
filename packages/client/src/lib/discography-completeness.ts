import { foldEnrichmentText } from './fold-enrichment-text';
import { libraryAlbums } from './library-albums';
import type { DiscographyCompleteness, EnrichmentTrack, MbReleaseGroup } from './music-enrichment';

/** Owned = a library album by this artist whose base title matches the
 *  release group (variant suffixes ignored on both sides). */
export function discographyCompleteness(
  tracks: EnrichmentTrack[],
  artistName: string,
  releaseGroups: MbReleaseGroup[],
): DiscographyCompleteness {
  const foldedArtist = foldEnrichmentText(artistName);
  const ownedAlbums = libraryAlbums(tracks).filter(
    (album) => foldEnrichmentText(album.artist) === foldedArtist,
  );
  const ownedGroups: DiscographyCompleteness['ownedGroups'] = [];
  const missing: MbReleaseGroup[] = [];
  for (const group of releaseGroups) {
    const match = ownedAlbums.find((album) => album.baseTitle === group.baseTitle);
    if (match) ownedGroups.push({ ...group, libraryAlbum: match.album });
    else missing.push(group);
  }
  const total = releaseGroups.length;
  return {
    total,
    owned: ownedGroups.length,
    percent: total ? Math.round((ownedGroups.length / total) * 100) : 0,
    ownedGroups,
    missing: [...missing].sort((a, b) => (b.year ?? 0) - (a.year ?? 0)),
  };
}
