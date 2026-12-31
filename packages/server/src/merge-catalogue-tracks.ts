import { foldText } from './fold-text';
import type { CatalogueTrack } from './music-catalogue';

export function mergeCatalogueTracks(
  tracks: CatalogueTrack[],
  query: string,
  sourcePriority: readonly string[] = [],
): CatalogueTrack[] {
  const foldedQuery = foldText(query);
  const byKey = new Map<string, CatalogueTrack>();
  for (const track of tracks) {
    const key = track.isrc
      ? `isrc:${track.isrc.toUpperCase()}`
      : `${foldText(track.title)}|${foldText(track.artist.split(/[,&]/)[0] ?? '')}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        ...track,
        providers: [...track.providers],
        externalRefs: [...track.externalRefs],
      });
      continue;
    }
    existing.providers = [...new Set([...existing.providers, ...track.providers])];
    existing.externalRefs.push(...track.externalRefs);
    existing.artworkUrl ??= track.artworkUrl;
    existing.previewUrl ??= track.previewUrl;
    existing.durationMs ??= track.durationMs;
    existing.isrc ??= track.isrc;
    if (track.explicitness === 'explicit' || existing.explicitness === null) {
      existing.explicitness = track.explicitness ?? existing.explicitness;
    }
    if (!existing.album) existing.album = track.album;
    existing.score = Math.max(existing.score, track.score);
  }
  return [...byKey.values()]
    .map((track) => ({
      ...track,
      score:
        track.score +
        (foldText(track.artist) === foldedQuery ? 50 : 0) +
        (foldText(track.artist).includes(foldedQuery) ? 20 : 0) +
        track.providers.length * 5 +
        (track.previewUrl ? 3 : 0) +
        // music.metadataSources: earlier sources rank higher.
        Math.max(
          0,
          ...track.providers.map((provider) => {
            const rank = sourcePriority.indexOf(provider);
            return rank === -1 ? 0 : (sourcePriority.length - rank) * 2;
          }),
        ),
    }))
    .sort((a, b) => b.score - a.score);
}
