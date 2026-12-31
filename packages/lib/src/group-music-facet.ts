import { facetLabel } from '@dockflow/lib/facet-label';
import { foldLibraryText } from '@dockflow/lib/fold-library-text';
import type {
  MetadataTrackLike,
  MusicFacet,
  MusicFacetGroup,
} from '@dockflow/lib/music/music-metadata';

export function groupMusicFacet<T extends MetadataTrackLike>(
  tracks: T[],
  facet: MusicFacet,
): MusicFacetGroup<T>[] {
  const groups = new Map<string, MusicFacetGroup<T>>();
  for (const track of tracks) {
    const label = facetLabel(track, facet);
    const key = foldLibraryText(label);
    const group = groups.get(key) ?? {
      key,
      label,
      tracks: [],
      totalDurationMs: 0,
      artworkUrl: track.artworkUrl,
    };
    group.tracks.push(track);
    group.totalDurationMs += track.durationMs ?? 0;
    if (!group.artworkUrl && track.artworkUrl) group.artworkUrl = track.artworkUrl;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => {
    if (facet === 'year' || facet === 'decade') {
      const yearA = Number.parseInt(a.label, 10);
      const yearB = Number.parseInt(b.label, 10);
      if (Number.isFinite(yearA) && Number.isFinite(yearB)) return yearB - yearA;
      if (Number.isFinite(yearA)) return -1;
      if (Number.isFinite(yearB)) return 1;
    }
    return foldLibraryText(a.label).localeCompare(foldLibraryText(b.label));
  });
}
