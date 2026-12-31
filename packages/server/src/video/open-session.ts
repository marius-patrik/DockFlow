import { createHash, randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { normalizeAudioEffects } from '@dockflow/client/lib/normalize-audio-effects';
import { normalizeDisplay } from '@dockflow/client/lib/normalize-display';
import { normalizeEffects } from '@dockflow/client/lib/normalize-effects';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import type { Capabilities } from './capabilities-input';
import { decidePipeline } from './decide-pipeline';
import { ladderFor } from './ladder-for';
import { probeFile } from './probe-file';
import { resolveVideoSource } from './resolve-video-source';
import { ensureSegments } from './segments';
import { MAX_SESSIONS_PER_USER, sessions, type VideoSession } from './session-store';
import { DEFAULT_VIDEO_OPTIONS, type VideoOptions } from './video-types';

export const MAX_REMOTE_VIDEO_BYTES = 16 * 1024 * 1024 * 1024;

export async function openSession(
  userId: string,
  relPath: string,
  caps: Capabilities,
  options: VideoOptions = DEFAULT_VIDEO_OPTIONS,
): Promise<VideoSession> {
  const { abs, rel, mtimeMs, size } = await resolveVideoSource(userId, relPath);
  options = {
    ...DEFAULT_VIDEO_OPTIONS,
    ...options,
    effects: normalizeEffects(options.effects),
    display: normalizeDisplay(options.display),
    audio: normalizeAudioEffects(options.audio),
  };
  let logoAbsPath: string | null = null;
  if (options.effects.overlay.logoPath) {
    const logo = resolveWorkspacePath(options.effects.overlay.logoPath);
    await assertWorkspacePathAllowed(logo.abs, { forbidInternalDirs: true });
    const logoInfo = await stat(logo.abs).catch((error: unknown) => {
      ignoreCaughtError(
        'open session',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    });
    if (!logoInfo?.isFile())
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: `Logo image not found: ${options.effects.overlay.logoPath}`,
      });
    logoAbsPath = logo.abs;
  }
  const probe = await probeFile(abs);
  const decision = decidePipeline(probe, caps, options);
  const mine = [...sessions.values()].filter((s) => s.userId === userId);
  if (mine.length >= MAX_SESSIONS_PER_USER) {
    const oldest = mine.sort((a, b) => a.createdAt - b.createdAt)[0];
    if (oldest) sessions.delete(oldest.id);
  }
  const session: VideoSession = {
    id: randomUUID(),
    userId,
    absPath: abs,
    relPath: rel,
    probe,
    pipeline: decision.kind,
    reason: decision.reason,
    cacheKey: createHash('sha256')
      .update(
        `${abs}:${mtimeMs}:${size}:${decision.kind}:${JSON.stringify({ ...options, display: undefined })}`,
      )
      .digest('hex')
      .slice(0, 32),
    positionSec: 0,
    createdAt: Date.now(),
    options,
    logoAbsPath,
    renditions:
      decision.kind === 'transcode' || decision.kind === 'burn-in'
        ? ladderFor(probe, options.maxHeight)
        : [],
  };
  sessions.set(session.id, session);
  if (session.pipeline !== 'direct') await ensureSegments(session);
  return session;
}
