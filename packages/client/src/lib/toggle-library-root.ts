import type { LibraryRoot } from '@dockflow/plugin-music/functions/music-settings-depth';

export function toggleLibraryRoot(roots: readonly LibraryRoot[], path: string): LibraryRoot[] {
  return roots.map((root) =>
    root.path === path ? { ...root, enabled: !root.enabled } : { ...root },
  );
}
