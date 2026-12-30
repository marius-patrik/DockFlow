import { randomUUID } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import {
  classifyStreamUrl,
  mapNetworkError,
  parseDashMpd,
  parseHlsPlaylist,
  parseIcecastDirectory,
  parseM3uPlaylist,
  parsePlsPlaylist,
  parsePodcastFeed,
  type StreamClassification,
} from '@dockflow/client/lib/video-network';
import { relayWindowSegments } from '@dockflow/client/lib/video-streaming';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { getAuth } from './auth';
import { hasHostAccess } from './host-access';
import { hostProcedure, protectedProcedure } from './procedure';
import { assertUpstreamUrlAllowed, isAlwaysBlockedIp, isLoopbackIp } from './upstream-url';
import { resolveWorkspacePath } from './workspace-path';

/**
 * Video slice 5 (.agents/notes/plans/video-player.md §9.5): network breadth.
 * HLS/DASH/progressive HTTP play direct in Shaka; everything the browser
 * cannot speak (RTSP cameras, RTMP, SRT, RTP/UDP, FTP, WebDAV, radio
 * mounts) relays through a server ffmpeg into a live HLS playlist —
 * the server prepares every byte, per ADR-0017. Podcast/RSS feeds and
 * the Icecast directory parse server-side. All fetching is SSRF-guarded
 * (upstream-url.ts) and host-gated: a host-access user already controls
 * the host, so LAN/loopback stream sources (cameras, dev servers) are
 * allowed, while cloud-metadata/link-local destinations stay blocked
 * for every scheme. Custom headers (cookie/referrer/auth) are accepted
 * per-open, never stored or logged.
 */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';
const RELAY_DIR = path.join(process.cwd(), 'data', 'video-cache', 'network');
const MAX_RELAYS_PER_USER = 4;
const MANIFEST_CAP_BYTES = 2 * 1024 * 1024;
const DIRECTORY_CAP_BYTES = 8 * 1024 * 1024;
const EPISODE_CAP_BYTES = 512 * 1024 * 1024;

const headersInput = z
  .record(z.string().max(64), z.string().max(1024))
  .refine((h) => Object.keys(h).length <= 8, 'too many headers')
  .default({});

const ALLOWED_HEADERS = new Set([
  'user-agent',
  'referer',
  'cookie',
  'authorization',
  'accept-language',
]);

export function sanitizeHeaders(input: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    const name = key.toLowerCase();
    if (!ALLOWED_HEADERS.has(name)) continue;
    if (/[\r\n]/.test(value)) continue;
    out[name] = value;
  }
  return out;
}

/**
 * Guard one stream URL. http(s) goes through the shared SSRF guard
 * (LAN + loopback allowed for host-gated users, metadata never);
 * other schemes get the same metadata/link-local literal check —
 * ffmpeg resolves names itself, and host access already implies host
 * control, so private camera addresses are the point.
 */
export async function assertStreamUrlAllowed(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a valid URL' });
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'metadata.google.internal' || host === 'metadata') {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Blocked metadata endpoint' });
  }
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    await assertUpstreamUrlAllowed(url, { allowPrivateNetwork: true, allowLoopback: true });
  } else if (net.isIP(host) && isAlwaysBlockedIp(host) && !isLoopbackIp(host)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Blocked link-local/metadata destination',
    });
  }
  return url;
}

/** Fetch text with SSRF guard on every redirect hop, capped. */
export async function fetchGuardedText(
  rawUrl: string,
  headers: Record<string, string>,
  capBytes: number,
): Promise<{ text: string; contentType: string; finalUrl: string; status: number }> {
  let current = rawUrl;
  for (let hop = 0; hop <= 5; hop++) {
    const url = await assertStreamUrlAllowed(current);
    const response = await fetch(url, {
      headers: { 'user-agent': 'Dockflow/1.0', ...sanitizeHeaders(headers) },
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    }).catch((cause: unknown) => {
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: mapNetworkError(cause instanceof Error ? cause.message : String(cause)).message,
      });
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) break;
      current = new URL(location, url).toString();
      continue;
    }
    if (!response.ok) {
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: mapNetworkError(`HTTP ${response.status}`).message,
      });
    }
    const reader = response.body?.getReader();
    if (!reader) return { text: '', contentType: '', finalUrl: current, status: response.status };
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > capBytes) {
        await reader.cancel().catch((error: unknown) => {
          ignoreCaughtError(
            'fetch guarded text in video network',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Response too large' });
      }
      chunks.push(value);
    }
    return {
      text: Buffer.concat(chunks).toString('utf8'),
      contentType: response.headers.get('content-type') ?? '',
      finalUrl: current,
      status: response.status,
    };
  }
  throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Too many redirects' });
}

// ------------------------------------------------------------- relay ----

export interface RelaySession {
  id: string;
  userId: string;
  url: string;
  kind: string;
  playlistUrl: string;
  startedAt: string;
  copyCodecs: boolean;
  proc: ReturnType<typeof Bun.spawn> | null;
  stderrTail: string;
}

const relays = new Map<string, RelaySession>();

/** ffmpeg argv for one relay, every input scheme → live HLS. Pure for smoke. */
export function buildRelayArgs(options: {
  url: string;
  kind: string;
  headers: Record<string, string>;
  copyCodecs: boolean;
  hasVideo: boolean;
  live: boolean;
  outDir: string;
  /** Advanced-open proxy (slice 15); http(s) inputs only. */
  proxyUrl?: string | null;
  /** Network cache setting (slice 15) sizing the live HLS window. */
  cacheMs?: number | undefined;
}): string[] {
  const args = [FFMPEG, '-hide_banner', '-loglevel', 'warning', '-nostdin'];
  if (options.kind === 'rtsp') args.push('-rtsp_transport', 'tcp', '-timeout', '10000000');
  if (options.url.startsWith('http')) {
    args.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5');
    const headerLines = Object.entries(sanitizeHeaders(options.headers))
      .map(([k, v]) => `${k}: ${v}`)
      .join('\r\n');
    if (headerLines) args.push('-headers', `${headerLines}\r\n`);
    if (options.proxyUrl) args.push('-http_proxy', options.proxyUrl);
  }
  args.push('-i', options.url);
  if (options.hasVideo) args.push('-map', '0:v:0?');
  args.push('-map', '0:a:0?');
  if (options.copyCodecs) {
    args.push('-c', 'copy');
  } else {
    if (options.hasVideo)
      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p');
    args.push('-c:a', 'aac', '-b:a', '160k', '-ac', '2');
  }
  args.push(
    '-f',
    'hls',
    '-hls_time',
    '2',
    '-hls_list_size',
    options.live ? String(relayWindowSegments(options.cacheMs ?? 1000)) : '0',
    '-hls_flags',
    options.live ? 'delete_segments+append_list' : 'append_list',
    '-hls_segment_filename',
    path.join(options.outDir, 'seg%05d.ts'),
    path.join(options.outDir, 'index.m3u8'),
  );
  return args;
}

interface RelayProbe {
  hasVideo: boolean;
  hasAudio: boolean;
  videoCodec: string | null;
  audioCodec: string | null;
  durationSec: number | null;
}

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

export async function stopRelay(id: string): Promise<boolean> {
  const session = relays.get(id);
  if (!session) return false;
  relays.delete(id);
  session.proc?.kill();
  await rm(path.join(RELAY_DIR, id), { recursive: true, force: true }).catch((error: unknown) => {
    ignoreCaughtError(
      'stop relay in video network',
      error,
      'best-effort teardown; the primary outcome is already decided',
    );
  });
  return true;
}

function publicRelay(session: RelaySession) {
  return {
    id: session.id,
    url: session.url,
    kind: session.kind,
    playlistUrl: session.playlistUrl,
    startedAt: session.startedAt,
    copyCodecs: session.copyCodecs,
    running: session.proc?.exitCode === null,
  };
}

/** Serve relay playlists/segments: authenticated, host-gated, owner-only. */
export async function handleNetworkRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/video/network/')) return null;
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await hasHostAccess(session.user.id)))
    return Response.json({ error: 'host access required' }, { status: 403 });
  const parts = url.pathname.split('/').filter(Boolean);
  const relay = parts[3] ? relays.get(parts[3]) : undefined;
  if (!relay || relay.userId !== session.user.id)
    return Response.json({ error: 'unknown relay' }, { status: 404 });
  const name = parts[4] ?? 'index.m3u8';
  if (!/^(index\.m3u8|seg\d{5}\.ts)$/.test(name))
    return Response.json({ error: 'bad segment name' }, { status: 400 });
  const file = Bun.file(path.join(RELAY_DIR, relay.id, name));
  if (!(await file.exists())) return Response.json({ error: 'segment not ready' }, { status: 404 });
  return new Response(file, {
    headers: {
      'content-type': name.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t',
      'cache-control': name.endsWith('.m3u8') ? 'no-cache' : 'private, max-age=60',
    },
  });
}

// ---------------------------------------------------------- procedures ----

const urlInput = z.string().min(1).max(4096);

export const videoNetworkProcedures = {
  networkClassify: protectedProcedure
    .input(z.object({ url: urlInput }))
    .query(({ input }) => classifyStreamUrl(input.url)),

  /**
   * Probe a network source without playing it: manifest ladder for
   * HLS/DASH, episodes for podcast feeds, range support for
   * progressive HTTP, classification + relay plan for the rest.
   */
  networkProbe: hostProcedure
    .input(z.object({ url: urlInput, headers: headersInput }))
    .mutation(async ({ input }) => {
      const classification = classifyStreamUrl(input.url);
      if (classification.kind === 'unsupported' || classification.kind === 'unknown') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: classification.reason ?? 'Unsupported stream URL',
        });
      }
      await assertStreamUrlAllowed(input.url);
      const base = { classification, hls: null, dash: null, podcast: null, rangeSeek: null };
      if (
        classification.kind === 'hls' ||
        classification.kind === 'dash' ||
        classification.kind === 'podcast' ||
        classification.kind === 'radio'
      ) {
        const fetched = await fetchGuardedText(input.url, input.headers, MANIFEST_CAP_BYTES);
        if (classification.kind === 'hls')
          return { ...base, hls: parseHlsPlaylist(fetched.text, fetched.finalUrl) };
        if (classification.kind === 'dash') return { ...base, dash: parseDashMpd(fetched.text) };
        if (classification.kind === 'podcast')
          return { ...base, podcast: parsePodcastFeed(fetched.text) };
        return base;
      }
      if (classification.kind === 'progressive' && input.url.startsWith('http')) {
        // Extensionless http may really be a manifest/feed — sniff it.
        const fetched = await fetchGuardedText(input.url, input.headers, 256 * 1024).catch(
          () => null,
        );
        if (fetched?.text.startsWith('#EXTM3U'))
          return {
            ...base,
            classification: { ...classification, kind: 'hls' as const, label: 'HLS stream' },
            hls: parseHlsPlaylist(fetched.text, fetched.finalUrl),
          };
        if (fetched?.text.includes('<MPD'))
          return {
            ...base,
            classification: { ...classification, kind: 'dash' as const, label: 'DASH stream' },
            dash: parseDashMpd(fetched.text),
          };
        if (fetched?.text.includes('<rss') || fetched?.text.includes('<feed'))
          return {
            ...base,
            classification: {
              ...classification,
              kind: 'podcast' as const,
              directPlayable: false,
              label: 'Podcast / RSS feed',
            },
            podcast: parsePodcastFeed(fetched.text),
          };
        const head = await fetch(input.url, {
          method: 'HEAD',
          headers: { 'user-agent': 'Dockflow/1.0', ...sanitizeHeaders(input.headers) },
          signal: AbortSignal.timeout(15_000),
        }).catch((error: unknown) => {
          ignoreCaughtError(
            'network probe in video network',
            error,
            'malformed or absent input is an expected validation outcome',
          );
          return null;
        });
        return {
          ...base,
          rangeSeek: head?.headers.get('accept-ranges')?.includes('bytes') ?? false,
        };
      }
      return base;
    }),

  /** Open a relay-needing stream; returns the HLS playlist to play. */
  networkOpen: hostProcedure
    .input(
      z.object({
        url: urlInput,
        headers: headersInput,
        proxyUrl: z.string().max(2048).nullable().default(null),
        cacheMs: z.number().int().min(0).max(60_000).default(1000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const classification = classifyStreamUrl(input.url);
      if (classification.kind === 'unsupported' || classification.kind === 'unknown') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: classification.reason ?? 'Unsupported stream URL',
        });
      }
      if (classification.kind === 'podcast') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'That URL is a podcast feed — pick an episode to play',
        });
      }
      await assertStreamUrlAllowed(input.url);
      const session = await startRelay(
        ctx.session.user.id,
        input.url,
        input.headers,
        classification,
        { proxyUrl: input.proxyUrl, cacheMs: input.cacheMs },
      );
      return { ...publicRelay(session), classification };
    }),

  networkStop: hostProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const session = relays.get(input.id);
      if (!session || session.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown relay session' });
      await stopRelay(input.id);
      return { stopped: true };
    }),

  networkSessions: hostProcedure.query(({ ctx }) =>
    [...relays.values()].filter((r) => r.userId === ctx.session.user.id).map(publicRelay),
  ),

  /** Icecast directory browse (dir.xiph.org), filtered server-side. */
  radioDirectory: hostProcedure
    .input(z.object({ search: z.string().max(128).default('') }))
    .query(async ({ input }) => {
      const fetched = await fetchGuardedText(
        'https://dir.xiph.org/yp.xml',
        {},
        DIRECTORY_CAP_BYTES,
      );
      const needle = input.search.trim().toLowerCase();
      const stations = parseIcecastDirectory(fetched.text)
        .filter(
          (s) =>
            !needle ||
            s.name.toLowerCase().includes(needle) ||
            (s.genre ?? '').toLowerCase().includes(needle),
        )
        .slice(0, 100);
      return { stations };
    }),

  /** Download one podcast episode into the workspace for offline play. */
  podcastDownload: hostProcedure
    .input(z.object({ url: urlInput, title: z.string().min(1).max(256) }))
    .mutation(async ({ input }) => {
      const url = await assertStreamUrlAllowed(input.url);
      if (url.protocol !== 'http:' && url.protocol !== 'https:')
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Episodes download over http(s)' });
      const safeTitle =
        input.title
          .replace(/[^\p{L}\p{N} _-]+/gu, '')
          .trim()
          .slice(0, 80) || 'episode';
      const extension = path.extname(url.pathname).slice(0, 8) || '.mp3';
      const relative = `video-output/podcasts/${safeTitle}${extension}`;
      const { abs } = resolveWorkspacePath(relative);
      await mkdir(path.dirname(abs), { recursive: true });
      const response = await fetch(url, {
        headers: { 'user-agent': 'Dockflow/1.0' },
        signal: AbortSignal.timeout(120_000),
      }).catch((cause: unknown) => {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: mapNetworkError(cause instanceof Error ? cause.message : String(cause)).message,
        });
      });
      if (!response.ok || !response.body)
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: mapNetworkError(`HTTP ${response.status}`).message,
        });
      const reader = response.body.getReader();
      const writer = Bun.file(abs).writer();
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > EPISODE_CAP_BYTES) {
          await reader.cancel().catch((error: unknown) => {
            ignoreCaughtError(
              'podcast download in video network',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
          });
          writer.end();
          await rm(abs, { force: true }).catch((error: unknown) => {
            ignoreCaughtError(
              'podcast download in video network',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
          });
          throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Episode too large' });
        }
        writer.write(value);
      }
      writer.end();
      return { path: relative, bytes: total };
    }),
};
