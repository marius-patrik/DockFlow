import { lstat, mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { assertMutablePath } from '../files/assert-mutable-path';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { isTrashEntryId } from './is-trash-entry-id';
import { movePath } from './move-path';
import { parseTrashMetadata } from './parse-trash-metadata';
import { trashPayloadPath } from './trash-payload-path';
import { trashRootForUser } from './trash-root-for-user';

/**
 * Restore one entry to its original path. Refuses to overwrite an
 * existing path unless the caller explicitly asks (git-discard undo,
 * where HEAD content now sits at the path); the target always passes
 * the shared workspace guards, so a tampered metadata file cannot
 * write outside the repo or into app-internal directories.
 */
export async function restoreTrashEntry(
  userId: string,
  id: string,
  options: { overwrite?: boolean | undefined } = {},
): Promise<{ path: string }> {
  if (!isTrashEntryId(id)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown trash entry' });
  }
  const entryDir = path.join(trashRootForUser(userId), id);
  const raw = await readFile(path.join(entryDir, 'metadata.json'), 'utf8').catch(
    (error: unknown) => {
      ignoreCaughtError(
        'restore trash entry',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    },
  );
  const meta = raw === null ? null : parseTrashMetadata(raw);
  if (!meta || meta.id !== id) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Trash entry not found' });
  }
  const { abs, rel } = resolveWorkspacePath(meta.originalPath, meta.repoRoot);
  assertMutablePath(rel, meta.repoRoot);
  await assertWorkspacePathAllowed(abs, {
    forbidInternalDirs: true,
    allowFinalSymlink: true,
    root: meta.repoRoot,
  });
  const exists = await lstat(abs).then(
    () => true,
    (error: unknown) => {
      ignoreCaughtError(
        'raw in restore trash entry',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return false;
    },
  );
  if (exists && !options.overwrite) {
    throw new TRPCError({ code: 'CONFLICT', message: `Already exists: ${rel}` });
  }
  await mkdir(path.dirname(abs), { recursive: true });
  if (exists) await rm(abs, { recursive: true, force: false });
  await movePath(trashPayloadPath(userId, id), abs);
  await rm(entryDir, { recursive: true, force: true });
  return { path: rel };
}
