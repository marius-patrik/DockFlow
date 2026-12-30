import { lstat, rm } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { createTrashEntry } from './create-trash-entry';
import { movePath } from './move-path';
import { trashPayloadPath } from './trash-payload-path';
import { trashRootForUser } from './trash-root-for-user';
import type { TrashEntryMeta, TrashOrigin } from './trash-types';

/**
 * Move a workspace path into the trash (the delete path). On failure
 * the entry shell is removed and the original is left in place, so a
 * failed trash never becomes a silent permanent delete.
 */
export async function moveToTrash(input: {
  userId: string;
  absPath: string;
  originalPath: string;
  repoRoot: string;
  origin: TrashOrigin;
}): Promise<TrashEntryMeta> {
  const stats = await lstat(input.absPath);
  const kind = stats.isSymbolicLink() ? 'symlink' : stats.isDirectory() ? 'directory' : 'file';
  const meta = await createTrashEntry({ ...input, kind });
  try {
    await movePath(input.absPath, trashPayloadPath(input.userId, meta.id));
  } catch (error) {
    await rm(path.join(trashRootForUser(input.userId), meta.id), {
      recursive: true,
      force: true,
    }).catch((error: unknown) => {
      ignoreCaughtError(
        'move to trash',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    throw error;
  }
  return meta;
}
