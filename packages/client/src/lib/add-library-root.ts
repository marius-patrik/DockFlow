import {
  type LibraryRoot,
  MAX_LIBRARY_ROOTS,
} from '@dockflow/plugin-music/functions/music-settings-depth';
import { validateLibraryRootPath } from './validate-library-root-path';

export function addLibraryRoot(
  roots: readonly LibraryRoot[],
  path: string,
): { roots: LibraryRoot[]; error?: string } {
  const valid = validateLibraryRootPath(path);
  if (!valid.ok) return { roots: [...roots], error: valid.reason };
  if (roots.some((root) => root.path === valid.path)) {
    return { roots: [...roots], error: 'That folder is already a library root.' };
  }
  if (roots.length >= MAX_LIBRARY_ROOTS) {
    return { roots: [...roots], error: `At most ${MAX_LIBRARY_ROOTS} library roots.` };
  }
  return { roots: [...roots, { path: valid.path, enabled: true }] };
}
