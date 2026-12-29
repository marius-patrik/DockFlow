import { cp, lstat, readlink, rename, rm, symlink } from 'node:fs/promises';

/**
 * Move a file/dir/symlink, falling back to copy+remove across
 * filesystems (trash store and repo may live on different mounts).
 * Symlinks move as links, never as their target's contents.
 */
export async function movePath(from: string, to: string): Promise<void> {
  try {
    await rename(from, to);
    return;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
  }
  const stats = await lstat(from);
  if (stats.isSymbolicLink()) {
    await symlink(await readlink(from), to);
  } else {
    await cp(from, to, { recursive: true, errorOnExist: true, force: false });
  }
  await rm(from, { recursive: true, force: false });
}
