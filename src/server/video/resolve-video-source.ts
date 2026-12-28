import { stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { effectiveHost } from '../hosts/effective-host';
import { fetchRemoteToCache } from '../hosts/remote-source';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from '../workspace-path';
import { CACHE_DIR } from './video-constants';

const MAX_REMOTE_VIDEO_BYTES = 16 * 1024 * 1024 * 1024;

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
  const info = await stat(abs).catch(() => null);
  if (!info?.isFile())
    throw new TRPCError({ code: 'NOT_FOUND', message: `Not a file: ${relPath}` });
  return { abs, rel, mtimeMs: info.mtimeMs, size: info.size };
}
