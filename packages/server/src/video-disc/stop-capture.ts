import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { CAPTURE_DIR, FFMPEG } from './disc-source-types';
import { run } from './run';
import { captures } from './video-disc-procedures';

export async function stopCapture(
  userId: string,
  id: string,
): Promise<{ outputPath: string | null; state: string }> {
  const session = captures.get(id);
  if (!session || session.userId !== userId)
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown capture session' });
  if (session.state === 'live') {
    session.state = 'stopped';
    session.proc?.kill('SIGINT');
    await Promise.race([session.proc?.exited, Bun.sleep(5000)]);
    session.proc?.kill();
  }
  const playlist = path.join(CAPTURE_DIR, id, 'index.m3u8');
  if (!(await Bun.file(playlist).exists())) return { outputPath: null, state: session.state };
  const outRel = `video-output/captures/capture-${id.slice(0, 8)}.${session.kind === 'microphone' ? 'm4a' : 'mp4'}`;
  const out = resolveWorkspacePath(outRel);
  await mkdir(path.dirname(out.abs), { recursive: true });
  const result = await run(
    [FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', '-i', playlist, '-c', 'copy', out.abs],
    10 * 60_000,
  );
  return { outputPath: result.code === 0 ? outRel : null, state: session.state };
}
