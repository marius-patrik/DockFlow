import { libraryShareAccess } from './library-share-access';
import type { LibrarySource } from './music-library-sources';

export function visibleLibrarySources(
  sources: readonly LibrarySource[],
  viewerId: string,
): Array<LibrarySource & { access: ReturnType<typeof libraryShareAccess> }> {
  return sources
    .map((source) => {
      const share = source.sharedWith.find((entry) => entry.accountId === viewerId);
      const access = libraryShareAccess({
        ownerId: source.ownerId,
        viewerId,
        role: share?.role ?? null,
      });
      return { ...source, access };
    })
    .filter((source) => source.access.canRead);
}
