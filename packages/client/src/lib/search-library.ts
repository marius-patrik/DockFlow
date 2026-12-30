import { normalizeExtendedMetadata } from '@dockflow/plugin-music/functions/music-metadata-depth/normalize-extended-metadata';
import { foldLibraryText } from './fold-library-text';
import type { LibraryTrackLike } from './music-library';

export function searchLibrary<T extends LibraryTrackLike>(tracks: T[], query: string): T[] {
  const folded = foldLibraryText(query);
  if (!folded) return tracks;
  const terms = folded.split(/\s+/);
  return tracks.filter((track) => {
    const extended = normalizeExtendedMetadata(track.extendedMetadata);
    const haystack = foldLibraryText(
      `${track.title} ${track.artist} ${track.album} ${track.albumArtist ?? ''} ${track.composer ?? ''} ${track.genre ?? ''} ${track.year ?? ''} ${track.musicalKey ?? ''} ${extended.artists.join(' ')} ${extended.label} ${extended.barcode} ${extended.catalogueNumber} ${extended.work} ${extended.movement} ${extended.conductor} ${extended.orchestra} ${extended.soloist} ${extended.genrePath.join(' ')}`,
    );
    return terms.every((term) => haystack.includes(term));
  });
}
