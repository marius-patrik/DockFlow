import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { mapNetworkError } from '@dockflow/client/lib/map-network-error';
import { parseM3uPlaylist } from '@dockflow/client/lib/parse-m3u-playlist';
import { parsePlsPlaylist } from '@dockflow/client/lib/parse-pls-playlist';
import type { StreamClassification } from '@dockflow/client/lib/video-network';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { assertStreamUrlAllowed } from './assert-stream-url-allowed';
import { buildRelayArgs } from './build-relay-args';
import { fetchGuardedText } from './fetch-guarded-text';
import { stopRelay } from './stop-relay';
import {
  FFPROBE,
  MAX_RELAYS_PER_USER,
  RELAY_DIR,
  type RelayProbe,
  type RelaySession,
  relays,
} from './video-network';

async function probeStreamUrl(url: string, kind: string): Promise<RelayProbe> {
  const args = [FFPROBE, '-hide_banner', '-loglevel', 'error'];
  if (kind === 'rtsp') args.push('-rtsp_transport', 'tcp', '-timeout', '10000000');
  args.push('-show_entries', 'stream=codec_type,codec_name:format=duration', '-of', 'json', url);
  const proc = Bun.spawn(args, { stdout: 'pipe', stderr: 'pipe' });
  const timer = setTimeout(() => proc.kill(), 20_000);
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  clearTimeout(timer);
  const code = await proc.exited;
  if (code !== 0) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: mapNetworkError(stderr.trim() || `ffprobe exited ${code}`).message,
    });
  }
  const parsed = JSON.parse(stdout) as {
    streams?: Array<{ codec_type?: string; codec_name?: string }>;
    format?: { duration?: string };
  };
  const video = parsed.streams?.find((s) => s.codec_type === 'video');
  const audio = parsed.streams?.find((s) => s.codec_type === 'audio');
  return {
    hasVideo: Boolean(video),
    hasAudio: Boolean(audio),
    videoCodec: video?.codec_name ?? null,
    audioCodec: audio?.codec_name ?? null,
    durationSec: parsed.format?.duration ? Number(parsed.format.duration) : null,
  };
}

/**
 * Start one relay session and wait until its playlist has a segment.
 * Exported for the smoke script (loopback fixture); the tRPC procedure
 * is the guarded entry point.
 */
export async function startRelay(
  userId: string,
  rawUrl: string,
  headers: Record<string, string>,
  classification: StreamClassification,
  options: { proxyUrl?: string | null; cacheMs?: number } = {},
): Promise<RelaySession> {
  const mine = [...relays.values()].filter((r) => r.userId === userId);
  if (mine.length >= MAX_RELAYS_PER_USER) {
    throw new TRPCError({
      code: 'TOO_MANY_REQUESTS',
      message: `At most ${MAX_RELAYS_PER_USER} network relays per account — stop one first`,
    });
  }
  // Radio playlists resolve to the mount URL inside.
  let url = rawUrl;
  if (classification.kind === 'radio') {
    const fetched = await fetchGuardedText(url, headers, 64 * 1024);
    const mount = fetched.text.includes('[playlist]')
      ? parsePlsPlaylist(fetched.text)
      : parseM3uPlaylist(fetched.text);
    if (!mount)
      throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Radio playlist had no stream URL' });
    url = mount;
    await assertStreamUrlAllowed(url);
  }
  const probe = await probeStreamUrl(url, classification.kind);
  const copyCodecs =
    (!probe.hasVideo || probe.videoCodec === 'h264') &&
    (!probe.hasAudio || probe.audioCodec === 'aac');
  const id = randomUUID();
  const outDir = path.join(RELAY_DIR, id);
  await mkdir(outDir, { recursive: true });
  const session: RelaySession = {
    id,
    userId,
    url,
    kind: classification.kind,
    playlistUrl: `/api/video/network/${id}/index.m3u8`,
    startedAt: new Date().toISOString(),
    copyCodecs,
    proc: null,
    stderrTail: '',
  };
  const proc = Bun.spawn(
    buildRelayArgs({
      url,
      kind: classification.kind,
      headers,
      copyCodecs,
      hasVideo: probe.hasVideo,
      live: classification.liveHint || probe.durationSec === null,
      outDir,
      // video.networkProxy / video.cacheNetworkMs settings.
      proxyUrl: options.proxyUrl ?? null,
      cacheMs: options.cacheMs,
    }),
    { stdout: 'ignore', stderr: 'pipe' },
  );
  session.proc = proc;
  relays.set(id, session);
  void (async () => {
    const reader = proc.stderr.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      session.stderrTail = (session.stderrTail + decoder.decode(value)).slice(-2000);
    }
  })().catch((error: unknown) => {
    ignoreCaughtError(
      'mine in video network',
      error,
      'malformed or absent input is an expected validation outcome',
    );
  });

  const playlist = path.join(outDir, 'index.m3u8');
  const deadline = Date.now() + 25_000;
  for (;;) {
    if (await Bun.file(playlist).exists()) {
      const text = await Bun.file(playlist).text();
      if (text.includes('.ts')) return session;
    }
    if (proc.exitCode !== null) {
      relays.delete(id);
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: mapNetworkError(session.stderrTail.trim() || 'relay exited').message,
      });
    }
    if (Date.now() > deadline) {
      await stopRelay(id);
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: mapNetworkError('timed out waiting for first segment').message,
      });
    }
    await Bun.sleep(250);
  }
}
