import type { LibraryRoot } from '@dockflow/lib/music/music-settings-depth';

export function toggleLibraryRoot(roots: readonly LibraryRoot[], path: string): LibraryRoot[] {
  return roots.map((root) =>
    root.path === path ? { ...root, enabled: !root.enabled } : { ...root },
  );
}
