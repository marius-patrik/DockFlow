import { copyFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { sequentialSnapshotName } from '../../lib/video-snapshot';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from '../workspace-path';
import { CACHE_DIR } from './video-constants';
import type { VideoSession } from './video-session-state';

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
  const existing = await readdir(resolved.abs).catch(() => [] as string[]);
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
