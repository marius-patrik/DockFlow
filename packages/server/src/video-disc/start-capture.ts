import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { buildCaptureArgs } from '@dockflow/client/lib/build-capture-args';
import { validateCaptureDevice } from '@dockflow/client/lib/validate-capture-device';
import { CAPTURE_PROFILES } from '@dockflow/client/lib/video-disc';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { TRPCError } from '@trpc/server';
import { CAPTURE_DIR, FFMPEG, MAX_CAPTURES_PER_USER } from './disc-source-types';
import { publicCapture } from './public-capture';
import { type CaptureSession, captures } from './video-disc-procedures';

export async function startCapture(
  userId: string,
  input: {
    kind: 'camera' | 'screen' | 'microphone';
    device: string;
    audioDevice?: string | undefined;
    profileId: string;
    durationSec: number | null;
  },
): Promise<ReturnType<typeof publicCapture>> {
  const platform = process.platform as 'linux' | 'darwin' | 'win32';
  const problem = validateCaptureDevice(input.kind, platform, input.device);
  if (problem)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Invalid capture device: expected ${problem}`,
    });
  if (
    [...captures.values()].filter((c) => c.userId === userId && c.state === 'live').length >=
    MAX_CAPTURES_PER_USER
  )
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Capture session limit reached' });
  const profile = CAPTURE_PROFILES.find((p) => p.id === input.profileId) ?? CAPTURE_PROFILES[0]!;
  const id = randomUUID();
  const dir = path.join(CAPTURE_DIR, id);
  await mkdir(dir, { recursive: true });
  const args = buildCaptureArgs(FFMPEG, {
    kind: input.kind,
    platform,
    device: input.device,
    audioDevice: input.audioDevice,
    profile,
    durationSec: input.durationSec,
    playlistPath: path.join(dir, 'index.m3u8'),
  });
  const proc = Bun.spawn(args, { stdout: 'ignore', stderr: 'pipe' });
  const session: CaptureSession = {
    id,
    userId,
    kind: input.kind,
    device: input.device,
    startedAt: Date.now(),
    proc,
    state: 'live',
    error: null,
  };
  captures.set(id, session);
  fireAndForget(
    'profile in video disc',
    (async () => {
      const stderr = await new Response(proc.stderr).text();
      const code = await proc.exited;
      if (session.state === 'live') {
        session.state = code === 0 ? 'stopped' : 'error';
        if (code !== 0) session.error = stderr.slice(-400) || `ffmpeg exited ${code}`;
      }
    })(),
  );
  // Fail fast on a missing device: wait for the first segment or an
  // ffmpeg exit, whichever comes first (bounded; load varies).
  for (let i = 0; i < 50 && session.state === 'live'; i++) {
    if (await Bun.file(path.join(dir, 'index.m3u8')).exists()) break;
    await Bun.sleep(100);
  }
  if (session.state === 'error')
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Capture failed to start: ${session.error}`,
    });
  return publicCapture(session);
}
