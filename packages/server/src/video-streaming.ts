import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { analyzeCadence } from '@dockflow/client/lib/analyze-cadence';
import { avSyncCorrection } from '@dockflow/client/lib/av-sync-correction';
import { classifyPageUrl } from '@dockflow/client/lib/classify-page-url';
import { deinterlaceDecision } from '@dockflow/client/lib/deinterlace-decision';
import { formatDigestAuthorization } from '@dockflow/client/lib/format-digest-authorization';
import { frameDropPolicy } from '@dockflow/client/lib/frame-drop-policy';
import { frameFilterChain } from '@dockflow/client/lib/frame-filter-chain';
import { mapNetworkError } from '@dockflow/client/lib/map-network-error';
import { normalizeAdvancedOpen } from '@dockflow/client/lib/normalize-advanced-open';
import { normalizeCacheSettings } from '@dockflow/client/lib/normalize-cache-settings';
import { normalizeReconnectPolicy } from '@dockflow/client/lib/normalize-reconnect-policy';
import { parseDidlLite } from '@dockflow/client/lib/parse-didl-lite';
import { parseDigestChallenge } from '@dockflow/client/lib/parse-digest-challenge';
import { parseSapAnnouncement } from '@dockflow/client/lib/parse-sap-announcement';
import { parseUpnpDeviceDescription } from '@dockflow/client/lib/parse-upnp-device-description';
import { reconnectPlan } from '@dockflow/client/lib/reconnect-plan';
import { refreshMatch } from '@dockflow/client/lib/refresh-match';
import { selectQualityVariant } from '@dockflow/client/lib/select-quality-variant';
import { timestampRecoveryArgs } from '@dockflow/client/lib/timestamp-recovery-args';
import { DEFAULT_CACHE, DEFAULT_RECONNECT } from '@dockflow/client/lib/video-streaming';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { assertStreamUrlAllowed } from './assert-stream-url-allowed';
import { fetchGuardedText } from './fetch-guarded-text';
import { hostProcedure, protectedProcedure } from './procedure';
import { resolveTool } from './resolve-tool';
import { resolveWorkspacePath } from './resolve-workspace-path';
import { sanitizeHeaders } from './sanitize-headers';
import { fetchUpstream } from './fetch-upstream';

/**
 * Video slice 15 (parity §15 remainder + §16): manual quality
 * override selection, digest-auth fetch, advanced-open options
 * (headers/referrer/cookie/proxy), cache + reconnect policy,
 * SAP announcement parsing, YouTube/Vimeo-class page-URL extraction
 * via the installed yt-dlp (formats only; no DRM circumvention),
 * UPnP/DLNA ContentDirectory browse, renderer status, and cadence
 * analysis (auto-deinterlace, field order, double-rate bob,
 * decimation, drop/dup + A/V-sync policy, refresh matching, VFR,
 * TS timestamp recovery). Auto-MCP via video.*. Network access is
 * host-gated and SSRF-guarded; credentials are per-open, never stored.
 */

const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';
const urlInput = z.string().min(1).max(4096);
const headersInput = z
  .record(z.string().max(64), z.string().max(1024))
  .refine((h) => Object.keys(h).length <= 8, 'too many headers')
  .default({});

function ytDlpPath(): string | null {
  const managed = resolveTool(['music', 'yt-dlp'], process.env.DOCKFLOW_YT_DLP);
  return existsSync(managed) || managed === process.env.DOCKFLOW_YT_DLP ? managed : 'yt-dlp';
}

async function run(
  command: string[],
  timeoutMs: number,
): Promise<{ code: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(command, { stdout: 'pipe', stderr: 'pipe' });
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  clearTimeout(timer);
  return { code, stdout, stderr };
}

const md5 = (value: string) => createHash('md5').update(value).digest('hex');

/** One guarded fetch honouring advanced-open headers + optional proxy. */
async function fetchAdvanced(
  rawUrl: string,
  advanced: ReturnType<typeof normalizeAdvancedOpen>,
  init: { method?: string; body?: string; extraHeaders?: Record<string, string> } = {},
): Promise<{ status: number; ok: boolean; headers: Headers; text: string }> {
  const url = await assertStreamUrlAllowed(rawUrl);
  const response = await fetchUpstream(url.href, {
    method: init.method ?? 'GET',
    headers: Object.entries({
      'user-agent': 'Dockflow/1.0',
      ...sanitizeHeaders(advanced.headers),
      ...(init.extraHeaders ?? {}),
    }),
    followRedirects: false,
    timeoutMs: 20_000,
    maxBytes: 4 * 1024 * 1024,
    policy: { allowPrivateNetwork: true, allowLoopback: true },
    ...(init.body ? { body: new TextEncoder().encode(init.body) } : {}),
    ...(advanced.proxyUrl ? { proxy: advanced.proxyUrl } : {}),
  }).catch((cause: unknown) => {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: mapNetworkError(cause instanceof Error ? cause.message : String(cause)).message,
    });
  });
  return {
    status: response.status,
    ok: response.status >= 200 && response.status < 300,
    headers: new Headers(response.headers),
    text: new TextDecoder().decode(response.body),
  };
}

export interface DigestProbeInput {
  url: string;
  headers?: Record<string, string> | undefined;
  referrer?: string | undefined;
  cookie?: string | undefined;
  userAgent?: string | undefined;
  proxyUrl?: string | undefined;
  username?: string | undefined;
  password?: string | undefined;
}

/** Digest/basic-auth probe core; exported for the smoke script. */
export async function digestProbeUrl(input: DigestProbeInput) {
  const advanced = normalizeAdvancedOpen(input);
  let response = await fetchAdvanced(input.url, advanced);
  let authUsed: 'none' | 'basic' | 'digest' = 'none';
  if (response.status === 401 && input.username) {
    const challengeHeader = response.headers.get('www-authenticate') ?? '';
    const challenge = parseDigestChallenge(challengeHeader);
    const url = new URL(input.url);
    if (challenge) {
      if (!challenge.algorithm.startsWith('MD5')) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Digest algorithm ${challenge.algorithm} is not supported (MD5 family only)`,
        });
      }
      const uri = `${url.pathname}${url.search}`;
      const cnonce = randomBytes(8).toString('hex');
      const nc = '00000001';
      let ha1 = md5(`${input.username}:${challenge.realm}:${input.password ?? ''}`);
      if (challenge.algorithm === 'MD5-SESS') {
        ha1 = md5(`${ha1}:${challenge.nonce}:${cnonce}`);
      }
      const ha2 = md5(`GET:${uri}`);
      const digest = challenge.qop
        ? md5(`${ha1}:${challenge.nonce}:${nc}:${cnonce}:${challenge.qop}:${ha2}`)
        : md5(`${ha1}:${challenge.nonce}:${ha2}`);
      response = await fetchAdvanced(input.url, advanced, {
        extraHeaders: {
          authorization: formatDigestAuthorization({
            username: input.username,
            realm: challenge.realm,
            nonce: challenge.nonce,
            uri,
            response: digest,
            qop: challenge.qop,
            nc,
            cnonce,
            opaque: challenge.opaque,
            algorithm: challenge.algorithm,
          }),
        },
      });
      authUsed = 'digest';
    } else if (/basic/i.test(challengeHeader)) {
      const token = Buffer.from(`${input.username}:${input.password ?? ''}`).toString('base64');
      response = await fetchAdvanced(input.url, advanced, {
        extraHeaders: { authorization: `Basic ${token}` },
      });
      authUsed = 'basic';
    }
  }
  const text = response.text.slice(0, 8192);
  return {
    status: response.status,
    ok: response.ok,
    authUsed,
    contentType: response.headers.get('content-type'),
    preview: text,
    proxyApplied: advanced.proxyUrl !== null,
  };
}

export const videoStreamingProcedures = {
  streamingCatalogue: protectedProcedure.query(() => ({
    defaultCache: DEFAULT_CACHE,
    defaultReconnect: DEFAULT_RECONNECT,
    pageSites: ['youtube', 'vimeo', 'twitch', 'dailymotion'],
    extractorAvailable: ytDlpPath() !== null,
    renderers: {
      chromecast:
        'Not available: no Cast SDK in the web shell; use the browser Cast menu on the tab.',
      airplay:
        'Not available in the web shell; Safari/macOS AirPlay from the video element where offered.',
      dlnaRenderer:
        'AVTransport control is parsed from device descriptions; pushing playback to a renderer is pending.',
    },
  })),

  /** Manual quality override over a probed ladder (pure selection). */
  qualitySelect: protectedProcedure
    .input(
      z.object({
        variants: z
          .array(
            z.object({
              uri: z.string().max(4096),
              bandwidth: z.number().nullable(),
              width: z.number().nullable(),
              height: z.number().nullable(),
            }),
          )
          .max(64),
        override: z.object({
          mode: z.enum(['auto', 'cap', 'exact']),
          maxHeight: z.number().int().min(72).max(4320).nullable(),
          maxBandwidth: z.number().int().positive().nullable(),
          exactUri: z.string().max(4096).nullable(),
        }),
      }),
    )
    .query(({ input }) => selectQualityVariant(input.variants, input.override)),

  cachePolicy: protectedProcedure
    .input(
      z.object({
        cache: z
          .object({
            liveMs: z.number().optional(),
            fileMs: z.number().optional(),
            discMs: z.number().optional(),
            networkMs: z.number().optional(),
          })
          .optional(),
        reconnect: z
          .object({
            maxRetries: z.number().optional(),
            baseDelayMs: z.number().optional(),
            capMs: z.number().optional(),
          })
          .optional(),
        attempt: z.number().int().min(0).max(20).default(0),
        positionSec: z.number().min(0).default(0),
        live: z.boolean().default(false),
      }),
    )
    .query(({ input }) => ({
      cache: normalizeCacheSettings(input.cache),
      reconnect: normalizeReconnectPolicy(input.reconnect),
      plan: reconnectPlan(
        input.attempt,
        normalizeReconnectPolicy(input.reconnect),
        input.positionSec,
        input.live,
      ),
    })),

  /**
   * Fetch a stream/manifest URL with advanced-open options and HTTP
   * Digest authentication (RFC 7616, MD5 + MD5-sess, qop=auth).
   * Returns status/content-type and a capped text preview so the
   * panel can verify credentials before opening playback.
   */
  digestProbe: hostProcedure
    .input(
      z.object({
        url: urlInput,
        headers: headersInput,
        referrer: z.string().max(2048).optional(),
        cookie: z.string().max(2048).optional(),
        userAgent: z.string().max(512).optional(),
        proxyUrl: z.string().max(2048).optional(),
        username: z.string().max(256).optional(),
        password: z.string().max(512).optional(),
      }),
    )
    .mutation(({ input }) => digestProbeUrl(input)),

  /** Parse SAP/SDP announcement text into playable RTP sessions. */
  sapParse: protectedProcedure
    .input(z.object({ text: z.string().min(1).max(65_536) }))
    .mutation(({ input }) => ({ sessions: parseSapAnnouncement(input.text) })),

  /**
   * YouTube/Vimeo-class page URL: classify, then extract formats
   * with yt-dlp (metadata only — playback streams the chosen format
   * URL; nothing is downloaded and no DRM is circumvented).
   */
  pageUrlProbe: hostProcedure.input(z.object({ url: urlInput })).mutation(async ({ input }) => {
    const info = classifyPageUrl(input.url);
    if (!info) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Not a recognised video page URL (YouTube/Vimeo/Twitch/Dailymotion)',
      });
    }
    await assertStreamUrlAllowed(input.url);
    const binary = ytDlpPath();
    if (!binary) {
      return { ...info, extractorAvailable: false, title: null, durationSec: null, formats: [] };
    }
    const result = await run(
      [binary, '--dump-json', '--no-playlist', '--no-warnings', input.url],
      60_000,
    );
    if (result.code !== 0) {
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: `yt-dlp extraction failed: ${result.stderr.trim().slice(-300)}`,
      });
    }
    const parsed = JSON.parse(result.stdout) as {
      title?: string;
      duration?: number;
      formats?: Array<{
        format_id?: string;
        url?: string;
        ext?: string;
        height?: number;
        width?: number;
        vcodec?: string;
        acodec?: string;
        tbr?: number;
        protocol?: string;
      }>;
    };
    const formats = (parsed.formats ?? [])
      .filter((f) => f.url && (f.protocol === 'https' || f.protocol === 'http' || !f.protocol))
      .slice(-40)
      .map((f) => ({
        formatId: f.format_id ?? '',
        url: f.url as string,
        ext: f.ext ?? null,
        width: f.width ?? null,
        height: f.height ?? null,
        vcodec: f.vcodec ?? null,
        acodec: f.acodec ?? null,
        bitrateKbps: f.tbr ?? null,
      }));
    return {
      ...info,
      extractorAvailable: true,
      title: parsed.title ?? null,
      durationSec: parsed.duration ?? null,
      formats,
    };
  }),

  /**
   * UPnP/DLNA: fetch a device description, then Browse its
   * ContentDirectory (SOAP) and parse the DIDL-Lite result into
   * containers + playable resource URLs.
   */
  upnpBrowse: hostProcedure
    .input(
      z.object({
        descriptionUrl: urlInput,
        objectId: z.string().max(256).default('0'),
      }),
    )
    .mutation(async ({ input }) => {
      const description = await fetchGuardedText(input.descriptionUrl, {}, 1024 * 1024);
      const device = parseUpnpDeviceDescription(description.text, description.finalUrl);
      if (!device.contentDirectoryControlUrl) {
        return { device, items: [], note: 'Device exposes no ContentDirectory service' };
      }
      const soap =
        '<?xml version="1.0" encoding="utf-8"?>' +
        '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
        '<s:Body><u:Browse xmlns:u="urn:schemas-upnp-org:service:ContentDirectory:1">' +
        `<ObjectID>${input.objectId.replace(/[<>&"]/g, '')}</ObjectID>` +
        '<BrowseFlag>BrowseDirectChildren</BrowseFlag><Filter>*</Filter>' +
        '<StartingIndex>0</StartingIndex><RequestedCount>200</RequestedCount><SortCriteria></SortCriteria>' +
        '</u:Browse></s:Body></s:Envelope>';
      const advanced = normalizeAdvancedOpen({});
      const response = await fetchAdvanced(device.contentDirectoryControlUrl, advanced, {
        method: 'POST',
        body: soap,
        extraHeaders: {
          'content-type': 'text/xml; charset="utf-8"',
          soapaction: '"urn:schemas-upnp-org:service:ContentDirectory:1#Browse"',
        },
      });
      const body = response.text;
      if (!response.ok) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: `ContentDirectory Browse failed: HTTP ${response.status}`,
        });
      }
      // DIDL-Lite arrives XML-escaped inside <Result>.
      const resultMatch = body.match(/<Result>([\s\S]*?)<\/Result>/);
      const didl = resultMatch
        ? resultMatch[1]!
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&amp;/g, '&')
        : body;
      return { device, items: parseDidlLite(didl), note: null };
    }),

  /**
   * Cadence analysis for a workspace file: field order, VFR,
   * telecine hint, auto-deinterlace decision, ffmpeg filter chain,
   * drop/dup + A/V-sync policy, refresh-rate matching.
   */
  frameAnalysis: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(4096),
        deinterlace: z.string().max(32).default('auto'),
        fieldOrderOverride: z.enum(['auto', 'tff', 'bff']).default('auto'),
        doubleRate: z.boolean().default(false),
        decimate: z.boolean().default(false),
        refreshHz: z.number().min(24).max(480).default(60),
        driftMs: z.number().min(-5000).max(5000).default(0),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs } = resolveWorkspacePath(input.path);
      const probe = await run(
        [
          FFPROBE,
          '-hide_banner',
          '-loglevel',
          'error',
          '-select_streams',
          'v:0',
          '-show_entries',
          'stream=codec_name,width,height,field_order,avg_frame_rate,r_frame_rate',
          '-of',
          'json',
          abs,
        ],
        20_000,
      );
      if (probe.code !== 0) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `ffprobe failed: ${probe.stderr.trim().slice(-300)}`,
        });
      }
      const stream = (
        JSON.parse(probe.stdout) as {
          streams?: Array<Record<string, string | number | undefined>>;
        }
      ).streams?.[0];
      const rate = (value: unknown): number | null => {
        if (typeof value !== 'string') return null;
        const [num, den] = value.split('/').map(Number);
        return den ? num! / den : num || null;
      };
      const analysis = analyzeCadence({
        fieldOrder: typeof stream?.field_order === 'string' ? stream.field_order : null,
        avgFps: rate(stream?.avg_frame_rate),
        rFps: rate(stream?.r_frame_rate),
        height: typeof stream?.height === 'number' ? stream.height : null,
      });
      const decision = deinterlaceDecision(input.deinterlace, analysis);
      return {
        codec: typeof stream?.codec_name === 'string' ? stream.codec_name : null,
        width: typeof stream?.width === 'number' ? stream.width : null,
        height: typeof stream?.height === 'number' ? stream.height : null,
        analysis,
        decision,
        filters: frameFilterChain({
          deinterlaceMode: decision.mode,
          fieldOrderOverride: input.fieldOrderOverride,
          doubleRate: input.doubleRate,
          decimate: input.decimate,
          detelecine: analysis.telecineHint,
        }),
        policy: frameDropPolicy({
          lateMs: 0,
          queueDepth: 0,
          audioDriftMs: input.driftMs,
          variableFrameRate: analysis.variableFrameRate,
        }),
        sync: avSyncCorrection(input.driftMs),
        refresh: analysis.fps ? refreshMatch(analysis.fps, input.refreshHz) : null,
        timestampArgs: timestampRecoveryArgs(0),
      };
    }),
};
