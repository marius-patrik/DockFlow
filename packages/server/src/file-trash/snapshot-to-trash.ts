import { cp, lstat, readlink, rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isEnvFile } from '../workspace-path';
import { createTrashEntry } from './create-trash-entry';
import { trashPayloadPath } from './trash-payload-path';
import { trashRootForUser } from './trash-root-for-user';
import type { TrashEntryMeta, TrashOrigin } from './trash-types';

/**
 * Copy a workspace path into the trash, leaving the original for the
 * destructive operation that follows (git discard). Env files inside
 * a snapshotted directory are never copied into the trash store.
 */
export async function snapshotToTrash(input: {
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
    const payload = trashPayloadPath(input.userId, meta.id);
    if (kind === 'symlink') {
      await symlink(await readlink(input.absPath), payload);
    } else {
      await cp(input.absPath, payload, {
        recursive: true,
        errorOnExist: true,
        force: false,
        filter: (source) => !isEnvFile(path.basename(source)),
      });
    }
  } catch (error) {
    await rm(path.join(trashRootForUser(input.userId), meta.id), {
      recursive: true,
      force: true,
    }).catch((error: unknown) => {
      ignoreCaughtError(
        'snapshot to trash',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    throw error;
  }
  return meta;
}
