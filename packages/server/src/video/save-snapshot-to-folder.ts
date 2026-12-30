import { copyFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { sequentialSnapshotName } from '@dockflow/client/lib/sequential-snapshot-name';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { CACHE_DIR, type VideoSession } from './session-store';

/**
 * Save a rendered snapshot into a workspace folder with sequential
 * naming (never overwrites). Directory is workspace-relative and
 * goes through the shared path guard; empty directory = no save.
 */
export async function saveSnapshotToFolder(
  session: VideoSession,
  cacheName: string,
  input: {
    directory: string;
    pattern: string;
    title: string;
    positionSec: number;
    format: 'jpeg' | 'png';
  },
): Promise<{ savedPath: string; fileName: string } | null> {
  const directory = input.directory.trim();
  if (!directory) return null;
  const resolved = resolveWorkspacePath(directory);
  await assertWorkspacePathAllowed(resolved.abs);
  await mkdir(resolved.abs, { recursive: true });
  await assertWorkspacePathAllowed(resolved.abs);
  const existing = await readdir(resolved.abs).catch((error: unknown) => {
    ignoreCaughtError(
      'save snapshot to folder in snapshot',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [] as string[];
  });
  const fileName = sequentialSnapshotName(
    input.pattern || '{title}-{time}s',
    { title: input.title, positionSec: input.positionSec },
    input.format,
    existing,
  );
  const target = path.join(resolved.abs, fileName);
  await assertWorkspacePathAllowed(target);
  await copyFile(path.join(CACHE_DIR, session.cacheKey, 'snapshots', cacheName), target);
  return { savedPath: `${resolved.rel}/${fileName}`, fileName };
}
