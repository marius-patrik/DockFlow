import { deriveSortName } from '@dockflow/plugin-music/functions/music-metadata-depth/derive-sort-name';
import { normalizeExtendedMetadata } from '@dockflow/plugin-music/functions/music-metadata-depth/normalize-extended-metadata';
import type { LibraryTrackLike } from './music-library';

export function titleSortKey(track: LibraryTrackLike): string {
  const extended = normalizeExtendedMetadata(track.extendedMetadata);
  return extended.titleSort || deriveSortName(track.title);
}
