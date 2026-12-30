import type {
  MetadataTrackLike,
  MusicFacet,
} from '@dockflow/plugin-music/functions/music-metadata';

export function facetLabel(track: MetadataTrackLike, facet: MusicFacet): string {
  if (facet === 'genre') return track.genre?.trim() || 'Unknown genre';
  if (facet === 'composer') return track.composer?.trim() || 'Unknown composer';
  if (facet === 'decade')
    return track.year ? `${Math.floor(track.year / 10) * 10}s` : 'Unknown decade';
  return track.year ? String(track.year) : 'Unknown year';
}
