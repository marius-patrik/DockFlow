import type { LibraryRoot } from '@dockflow/lib/music/music-settings-depth';

export function removeLibraryRoot(roots: readonly LibraryRoot[], path: string): LibraryRoot[] {
  return roots.filter((root) => root.path !== path);
}
