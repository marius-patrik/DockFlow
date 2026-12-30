/** Video source resolution and session opening (split from ../video.ts). */
import { createHash, randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { normalizeAudioEffects } from '@dockflow/client/lib/video-audio';
import { normalizeDisplay, normalizeEffects } from '@dockflow/client/lib/video-display';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { effectiveHost } from '../hosts/effective-host';
import { fetchRemoteToCache } from '../hosts/fetch-remote-to-cache';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from '../workspace-path';
import type { Capabilities } from './capabilities-input';
import { decidePipeline } from './decide-pipeline';
import { isBitmapSubtitle } from './is-bitmap-subtitle';
import { ladderFor } from './ladder-for';
import { probeFile } from './probe-file';
import { ensureSegments } from './segments';
import { CACHE_DIR, MAX_SESSIONS_PER_USER, sessions, type VideoSession } from './session-store';
import { DEFAULT_VIDEO_OPTIONS, type VideoOptions } from './video-types';

export function publicSession(session: VideoSession) {
  const subtitles = session.probe.streams
    .filter((s) => s.kind === 'subtitle')
    .map((s) => ({
      index: s.index,
      codec: s.codec,
      language: s.language,
      title: s.title,
      isDefault: s.isDefault,
      isForced: s.isForced,
      ass: s.codec === 'ass' || s.codec === 'ssa',
      bitmap: isBitmapSubtitle(s.codec),
      vttUrl: `/api/video/sub/${session.id}/${s.index}.vtt`,
      assUrl:
        s.codec === 'ass' || s.codec === 'ssa'
          ? `/api/video/sub/${session.id}/${s.index}.ass`
          : null,
    }));
  return {
    id: session.id,
    path: session.relPath,
    title: session.probe.tags.title ?? path.basename(session.relPath),
    probe: session.probe,
    pipeline: session.pipeline,
    reason: session.reason,
    manifestUrl:
      session.pipeline === 'direct'
        ? null
        : `/api/video/hls/${session.id}/${session.renditions.length > 1 ? 'master.m3u8' : 'index.m3u8'}`,
    renditions: session.renditions,
    options: session.options,
    audioTracks: session.probe.streams
      .filter((s) => s.kind === 'audio')
      .map((s) => ({
        index: s.index,
        codec: s.codec,
        language: s.language,
        title: s.title,
        channels: s.channels,
        isDefault: s.isDefault,
      })),
    chapters: session.probe.chapters,
    streamUrl: session.pipeline === 'direct' ? `/api/video/stream/${session.id}` : null,
    subtitles,
    subtitleFonts: session.probe.streams
      .filter((s) => s.kind === 'attachment')
      .map((s) => ({
        index: s.index,
        codec: s.codec,
        title: s.title,
        url: `/api/video/font/${session.id}/${s.index}`,
      })),
    positionSec: session.positionSec,
  };
}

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
