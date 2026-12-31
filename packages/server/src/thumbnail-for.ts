import { createHash } from 'node:crypto';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { FFMPEG, THUMB_DIR } from './video-metadata';
import { run } from './video-metadata-run';

/** Generate (or reuse) a cached JPEG thumbnail at 10% into the file. */
export async function thumbnailFor(
  absPath: string,
  durationSec: number | null,
): Promise<{ cachePath: string; cached: boolean }> {
  await mkdir(THUMB_DIR, { recursive: true });
  const info = await stat(absPath);
  const key = createHash('sha256')
    .update(`${absPath}:${info.size}:${Math.round(info.mtimeMs)}`)
    .digest('hex')
    .slice(0, 32);
  const cachePath = path.join(THUMB_DIR, `${key}.jpg`);
  const existing = await stat(cachePath).catch((error: unknown) => {
    ignoreCaughtError(
      'thumbnail for in video metadata',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  if (existing && existing.size > 0) return { cachePath, cached: true };
  const atSec = durationSec && durationSec > 2 ? Math.min(durationSec * 0.1, durationSec - 1) : 0;
  const result = await run(
    [
      FFMPEG,
      '-v',
      'error',
      '-y',
      '-ss',
      String(atSec),
      '-i',
      absPath,
      '-frames:v',
      '1',
      '-vf',
      'scale=320:-2',
      '-q:v',
      '4',
      cachePath,
    ],
    60_000,
  );
  if (result.code !== 0)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Thumbnail failed: ${result.stderr.slice(0, 300)}`,
    });
  return { cachePath, cached: false };
}
