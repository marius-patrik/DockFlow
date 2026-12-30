import type { LibraryRoot } from '@dockflow/plugin-music/functions/music-settings-depth';

export function removeLibraryRoot(roots: readonly LibraryRoot[], path: string): LibraryRoot[] {
  return roots.filter((root) => root.path !== path);
}
