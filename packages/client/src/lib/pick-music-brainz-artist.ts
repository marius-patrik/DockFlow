import { foldEnrichmentText } from './fold-enrichment-text';
import type { MbArtist } from './music-enrichment';
import { parseMusicBrainzArtist } from './music-enrichment-parse-music-brainz-artist';

/** Pick the best artist-search hit: exact folded name beats raw score. */
export function pickMusicBrainzArtist(json: unknown, wantedName: string): MbArtist | null {
  const artists = (json as { artists?: unknown[] } | null)?.artists ?? [];
  const parsed = artists
    .map((entry) => parseMusicBrainzArtist(entry))
    .filter((entry): entry is MbArtist => entry !== null);
  if (!parsed.length) return null;
  const wanted = foldEnrichmentText(wantedName);
  return (
    parsed.find((entry) => foldEnrichmentText(entry.name) === wanted) ??
    [...parsed].sort((a, b) => b.score - a.score)[0] ??
    null
  );
}
