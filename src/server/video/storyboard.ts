import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { runVideoCommand } from './run-video-command';
import { CACHE_DIR, FFMPEG } from './video-constants';
import type { VideoSession } from './video-session-state';

export async function storyboard(
  session: VideoSession,
): Promise<{ intervalSec: number; count: number }> {
  const duration = session.probe.durationSec ?? 0;
  const intervalSec = Math.max(5, Math.ceil(duration / 60 / 5) * 5 || 5);
  const count = Math.max(1, Math.min(60, Math.ceil(duration / intervalSec)));
  const dir = path.join(CACHE_DIR, session.cacheKey, 'storyboard');
  await mkdir(dir, { recursive: true });
  if (!(await Bun.file(path.join(dir, '.complete')).exists())) {
    const result = await runVideoCommand(
      [
        FFMPEG,
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        session.absPath,
        '-vf',
        `fps=1/${intervalSec},scale=160:-2`,
        '-frames:v',
        String(count),
        path.join(dir, 'sb%03d.jpg'),
      ],
      300_000,
    );
    if (result.code !== 0)
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: `storyboard failed: ${result.stderr.slice(0, 300)}`,
      });
    await Bun.write(path.join(dir, '.complete'), 'ok');
  }
  return { intervalSec, count };
}
