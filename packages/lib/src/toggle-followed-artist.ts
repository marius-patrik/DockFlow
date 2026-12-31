import { foldEnrichmentText } from '@dockflow/lib/fold-enrichment-text';
import type { FollowedArtist } from '@dockflow/lib/music-enrichment';

export function toggleFollowedArtist(
  followed: FollowedArtist[],
  artist: { name: string; mbid: string | null },
  nowIso: string,
): FollowedArtist[] {
  const folded = foldEnrichmentText(artist.name);
  if (followed.some((entry) => foldEnrichmentText(entry.name) === folded)) {
    return followed.filter((entry) => foldEnrichmentText(entry.name) !== folded);
  }
  return [{ name: artist.name, mbid: artist.mbid, since: nowIso.slice(0, 10) }, ...followed].slice(
    0,
    200,
  );
}
