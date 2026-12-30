import { stat } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { effectiveHost } from '../hosts/effective-host';
import { fetchRemoteToCache } from '../hosts/fetch-remote-to-cache';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { MAX_REMOTE_VIDEO_BYTES } from './open-session';
import { CACHE_DIR } from './session-store';

/**
 * SSH slice 4: a video path on a selected SSH host is materialised
 * once into the local cache (keyed by size+mtime) so ffprobe/ffmpeg
 * and Range serving keep seekable files; Local paths resolve in the
 * workspace as before.
 */
export async function resolveVideoSource(
  userId: string,
  relPath: string,
): Promise<{ abs: string; rel: string; mtimeMs: number; size: number }> {
  const host = await effectiveHost(userId);
  if (host.kind === 'ssh') {
    const fetched = await fetchRemoteToCache(host, relPath, {
      cacheDir: path.join(CACHE_DIR, 'remote'),
      maxBytes: MAX_REMOTE_VIDEO_BYTES,
    });
    return { abs: fetched.abs, rel: fetched.rel, mtimeMs: fetched.mtimeMs, size: fetched.size };
  }
  const { abs, rel } = resolveWorkspacePath(relPath);
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  const info = await stat(abs).catch((error: unknown) => {
    ignoreCaughtError(
      'resolve video source in open session',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  if (!info?.isFile())
    throw new TRPCError({ code: 'NOT_FOUND', message: `Not a file: ${relPath}` });
  return { abs, rel, mtimeMs: info.mtimeMs, size: info.size };
}
