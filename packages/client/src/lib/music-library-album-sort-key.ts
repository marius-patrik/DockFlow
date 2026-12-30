import type { LibraryTrackLike } from './music-library';
import { deriveSortName } from './music-metadata-depth/derive-sort-name';
import { normalizeExtendedMetadata } from './music-metadata-depth/normalize-extended-metadata';

export function albumSortKey(track: LibraryTrackLike): string {
  const extended = normalizeExtendedMetadata(track.extendedMetadata);
  return extended.albumSort || deriveSortName(track.album);
}
