import { foldEnrichmentText } from './fold-enrichment-text';
import { libraryAlbums } from './library-albums';
import type { EnrichmentTrack, LibraryAlbum, ReleaseVariantGroup } from './music-enrichment';

export function groupReleaseVariants(tracks: EnrichmentTrack[]): ReleaseVariantGroup[] {
  const byKey = new Map<string, LibraryAlbum[]>();
  for (const album of libraryAlbums(tracks)) {
    const key = `${foldEnrichmentText(album.artist)}|${album.baseTitle}`;
    byKey.set(key, [...(byKey.get(key) ?? []), album]);
  }
  return [...byKey.values()]
    .filter((variants) => variants.length > 1)
    .map((variants) => {
      const sorted = [...variants].sort((a, b) => b.trackCount - a.trackCount);
      const standard = variants.find((variant) => variant.variant === 'standard');
      return {
        artist: variants[0]?.artist ?? '',
        baseTitle: variants[0]?.baseTitle ?? '',
        displayTitle: (standard ?? sorted[0])?.album ?? '',
        variants: sorted,
        preferredAlbum: sorted[0]?.album ?? '',
      };
    })
    .sort((a, b) => a.artist.localeCompare(b.artist));
}
