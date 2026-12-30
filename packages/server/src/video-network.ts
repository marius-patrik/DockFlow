import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { classifyStreamUrl } from '@dockflow/client/lib/classify-stream-url';
import { mapNetworkError } from '@dockflow/client/lib/map-network-error';
import { parseDashMpd } from '@dockflow/client/lib/parse-dash-mpd';
import { parseHlsPlaylist } from '@dockflow/client/lib/parse-hls-playlist';
import { parseIcecastDirectory } from '@dockflow/client/lib/parse-icecast-directory';
import { parsePodcastFeed } from '@dockflow/client/lib/parse-podcast-feed';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { assertStreamUrlAllowed } from './assert-stream-url-allowed';
import { fetchGuardedText } from './fetch-guarded-text';
import { hostProcedure, protectedProcedure } from './procedure';
import { resolveWorkspacePath } from './resolve-workspace-path';
import { sanitizeHeaders } from './sanitize-headers';
import { startRelay } from './start-relay';
import { stopRelay } from './stop-relay';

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

export const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';

export const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';

export const RELAY_DIR = path.join(process.cwd(), 'data', 'video-cache', 'network');

export const MAX_RELAYS_PER_USER = 4;

const MANIFEST_CAP_BYTES = 2 * 1024 * 1024;

const DIRECTORY_CAP_BYTES = 8 * 1024 * 1024;

const EPISODE_CAP_BYTES = 512 * 1024 * 1024;

const headersInput = z
  .record(z.string().max(64), z.string().max(1024))
  .refine((h) => Object.keys(h).length <= 8, 'too many headers')
  .default({});

export const ALLOWED_HEADERS = new Set([
  'user-agent',
  'referer',
  'cookie',
  'authorization',
  'accept-language',
]);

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

export const relays = new Map<string, RelaySession>();

export interface RelayProbe {
  hasVideo: boolean;
  hasAudio: boolean;
  videoCodec: string | null;
  audioCodec: string | null;
  durationSec: number | null;
}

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
        const head = await fetchUpstream(input.url, {
          method: 'HEAD',
          headers: Object.entries({
            'user-agent': 'Dockflow/1.0',
            ...sanitizeHeaders(input.headers),
          }),
          maxBytes: 64 * 1024,
          timeoutMs: 15_000,
          policy: { allowPrivateNetwork: true, allowLoopback: true },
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
          rangeSeek:
            head?.headers.find(([name]) => name === 'accept-ranges')?.[1].includes('bytes') ??
            false,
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
      const response = await fetchUpstreamStream(url.href, {
        headers: [['user-agent', 'Dockflow/1.0']],
        timeoutMs: 120_000,
        policy: { allowPrivateNetwork: true, allowLoopback: true },
      }).catch((cause: unknown) => {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: mapNetworkError(cause instanceof Error ? cause.message : String(cause)).message,
        });
      });
      if (response.status < 200 || response.status >= 300 || !response.body)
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
