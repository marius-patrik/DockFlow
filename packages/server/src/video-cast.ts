import { randomBytes, randomUUID } from 'node:crypto';
import dgram from 'node:dgram';
import path from 'node:path';
import { buildBrowseSoapResponse } from '@dockflow/client/lib/build-browse-soap-response';
import { buildContentDirectoryDidl } from '@dockflow/client/lib/build-content-directory-didl';
import { buildDeviceDescription } from '@dockflow/client/lib/build-device-description';
import { buildProtocolInfoSoapResponse } from '@dockflow/client/lib/build-protocol-info-soap-response';
import { buildRendererMetadata } from '@dockflow/client/lib/build-renderer-metadata';
import { buildRendererTranscodeArgs } from '@dockflow/client/lib/build-renderer-transcode-args';
import { buildSoapEnvelope } from '@dockflow/client/lib/build-soap-envelope';
import { buildSsdpSearch } from '@dockflow/client/lib/build-ssdp-search';
import { classifySsdpDevice } from '@dockflow/client/lib/classify-ssdp-device';
import { decideRendererPlayback } from '@dockflow/client/lib/decide-renderer-playback';
import { dedupeSsdpResponses } from '@dockflow/client/lib/dedupe-ssdp-responses';
import { mimeForExtension } from '@dockflow/client/lib/mime-for-extension';
import { parsePositionInfo } from '@dockflow/client/lib/parse-position-info';
import { parseSinkProtocolInfo } from '@dockflow/client/lib/parse-sink-protocol-info';
import { parseSoapFault } from '@dockflow/client/lib/parse-soap-fault';
import { parseSoapValue } from '@dockflow/client/lib/parse-soap-value';
import { parseSsdpResponse } from '@dockflow/client/lib/parse-ssdp-response';
import { parseTransportInfo } from '@dockflow/client/lib/parse-transport-info';
import { parseUpnpDeviceDescription } from '@dockflow/client/lib/parse-upnp-device-description';
import { rendererProfileById } from '@dockflow/client/lib/renderer-profile-by-id';
import { rendererSoapCall } from '@dockflow/client/lib/renderer-soap-call';
import { soapActionHeader } from '@dockflow/client/lib/soap-action-header';
import {
  AV_TRANSPORT_SERVICE,
  CAST_STATUS,
  CONNECTION_MANAGER_SERVICE,
  RENDERER_PROFILES,
  RENDERING_CONTROL_SERVICE,
  type RendererDecision,
  type SinkProtocol,
  SSDP_MULTICAST_HOST,
  SSDP_PORT,
  SSDP_SEARCH_TARGETS,
} from '@dockflow/client/lib/video-cast';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { assertStreamUrlAllowed } from './assert-stream-url-allowed';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { videoLibraryItems } from './db/schema';
import { fetchGuardedText } from './fetch-guarded-text';
import { fetchUpstream } from './fetch-upstream';
import { hostProcedure, protectedProcedure } from './procedure';
import { requireDb } from './require-db';
import { resolveWorkspacePath } from './resolve-workspace-path';

/**
 * Video slice 20 (parity §24): SSDP discovery, DLNA renderer control
 * with per-device transcode fallback, Dockflow as a tokenised DLNA
 * media server, Chromecast/AirPlay status. Auto-MCP via video.*.
 * Device access is host-gated; every device URL passes the stream
 * SSRF guard (LAN allowed for host users, metadata never).
 * Contract: .agents/requirements/video-cast-dlna.md.
 */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const urlInput = z.string().min(1).max(4096);

interface DlnaShare {
  token: string;
  userId: string;
  uuid: string;
  expiresAt: number;
}

const sharesByToken = new Map<string, DlnaShare>();
const shareByUser = new Map<string, string>();

function liveShare(token: string): DlnaShare | null {
  const share = sharesByToken.get(token);
  if (!share) return null;
  if (share.expiresAt < Date.now()) {
    sharesByToken.delete(token);
    if (shareByUser.get(share.userId) === token) shareByUser.delete(share.userId);
    return null;
  }
  return share;
}

function mintShare(userId: string, ttlHours: number): DlnaShare {
  const prior = shareByUser.get(userId);
  if (prior) sharesByToken.delete(prior);
  const share: DlnaShare = {
    token: randomBytes(24).toString('base64url'),
    userId,
    uuid: randomUUID(),
    expiresAt: Date.now() + ttlHours * 3600_000,
  };
  sharesByToken.set(share.token, share);
  shareByUser.set(userId, share.token);
  return share;
}

function ensureShare(userId: string): DlnaShare {
  const existing = shareByUser.get(userId);
  const live = existing ? liveShare(existing) : null;
  return live ?? mintShare(userId, 24);
}

async function soapCall(
  controlUrl: string,
  serviceType: string,
  action: string,
  args: Record<string, string | number>,
): Promise<string> {
  const url = await assertStreamUrlAllowed(controlUrl);
  const response = await fetchUpstream(url.href, {
    method: 'POST',
    headers: [
      ['content-type', 'text/xml; charset="utf-8"'],
      ['soapaction', soapActionHeader(serviceType, action)],
      ['user-agent', 'Dockflow/1.0'],
    ],
    body: new TextEncoder().encode(buildSoapEnvelope(serviceType, action, args)),
    followRedirects: false,
    timeoutMs: 15_000,
    maxBytes: 1024 * 1024,
    policy: { allowPrivateNetwork: true, allowLoopback: true },
  }).catch((cause: unknown) => {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Renderer ${action} failed: ${cause instanceof Error ? cause.message : String(cause)}`,
    });
  });
  const text = new TextDecoder().decode(response.body);
  const fault = parseSoapFault(text);
  if (response.status < 200 || response.status >= 300 || fault) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: fault ?? `Renderer ${action} failed: HTTP ${response.status}`,
    });
  }
  return text;
}

async function deviceFor(descriptionUrl: string) {
  const description = await fetchGuardedText(descriptionUrl, {}, 1024 * 1024);
  return parseUpnpDeviceDescription(description.text, description.finalUrl);
}

async function sinkFor(descriptionUrl: string): Promise<SinkProtocol[]> {
  const device = await deviceFor(descriptionUrl);
  if (!device.connectionManagerControlUrl) return [];
  const xml = await soapCall(
    device.connectionManagerControlUrl,
    CONNECTION_MANAGER_SERVICE,
    'GetProtocolInfo',
    {},
  ).catch((error: unknown) => {
    ignoreCaughtError(
      'sink for in video cast',
      error,
      'optional remote data; the fallback renders without it',
    );
    return '';
  });
  return parseSinkProtocolInfo(xml);
}

async function libraryRows(userId: string) {
  const db = requireDb();
  const rows = await db
    .select()
    .from(videoLibraryItems)
    .where(and(eq(videoLibraryItems.userId, userId), eq(videoLibraryItems.missing, false)))
    .orderBy(asc(videoLibraryItems.title));
  return rows;
}

export const videoCastProcedures = {
  castCatalogue: protectedProcedure.query(() => ({
    profiles: RENDERER_PROFILES,
    status: CAST_STATUS,
    ssdpTargets: SSDP_SEARCH_TARGETS,
  })),

  /** Real SSDP M-SEARCH discovery; empty is a plain result. */
  upnpDiscover: hostProcedure
    .input(z.object({ timeoutMs: z.number().int().min(500).max(8000).default(3000) }).prefault({}))
    .mutation(async ({ input }) => {
      const responses: ReturnType<typeof parseSsdpResponse>[] = [];
      const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      socket.on('message', (message) => {
        responses.push(parseSsdpResponse(message.toString('utf8')));
      });
      socket.on('error', () => undefined);
      await new Promise<void>((resolve) => {
        socket.bind(0, () => resolve());
      });
      for (const target of SSDP_SEARCH_TARGETS) {
        const datagram = Buffer.from(buildSsdpSearch(target, 2));
        socket.send(datagram, SSDP_PORT, SSDP_MULTICAST_HOST, () => undefined);
      }
      await new Promise((resolve) => setTimeout(resolve, input.timeoutMs));
      socket.close();
      const unique = dedupeSsdpResponses(responses);
      const devices = await Promise.all(
        unique.slice(0, 32).map(async (response) => {
          const kind = classifySsdpDevice(response.searchTarget, response.usn);
          const device = await deviceFor(response.location as string).catch((error: unknown) => {
            ignoreCaughtError(
              'upnp discover in video cast',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
            return null;
          });
          return {
            descriptionUrl: response.location as string,
            server: response.server,
            searchTarget: response.searchTarget,
            kind,
            friendlyName: device?.friendlyName ?? null,
            manufacturer: device?.manufacturer ?? null,
            modelName: device?.modelName ?? null,
            deviceType: device?.deviceType ?? null,
            canBrowse: Boolean(device?.contentDirectoryControlUrl),
            canRender: Boolean(device?.avTransportControlUrl),
            canVolume: Boolean(device?.renderingControlUrl),
          };
        }),
      );
      return {
        devices,
        note:
          devices.length === 0
            ? 'No UPnP devices answered SSDP multicast on this network. Devices on another VLAN/subnet, or a VM without LAN multicast, will not appear; paste a description URL to browse or render directly.'
            : null,
      };
    }),

  rendererProtocolInfo: hostProcedure
    .input(z.object({ descriptionUrl: urlInput }))
    .mutation(async ({ input }) => ({ sink: await sinkFor(input.descriptionUrl) })),

  /**
   * Play a library item (or external media URL) on a DLNA renderer:
   * sink-aware direct/transcode decision, tokenised media URL the
   * renderer fetches, SetAVTransportURI + Play.
   */
  rendererPlay: hostProcedure
    .input(
      z.object({
        descriptionUrl: urlInput,
        libraryItemId: z.number().int().nullable().default(null),
        mediaUrl: z.string().max(4096).nullable().default(null),
        title: z.string().max(300).nullable().default(null),
        profile: z.enum(['auto', 'original', '1080p', '720p', '480p', 'audio']).default('auto'),
        origin: z.string().max(512).nullable().default(null),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const device = await deviceFor(input.descriptionUrl);
      if (!device.avTransportControlUrl) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Device exposes no AVTransport service; it cannot render.',
        });
      }
      let mediaUrl: string;
      let title = input.title ?? 'Dockflow video';
      let decision: RendererDecision;
      if (input.libraryItemId !== null) {
        const rows = await libraryRows(ctx.session.user.id);
        const item = rows.find((row) => row.id === input.libraryItemId);
        if (!item) throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown library item' });
        title = input.title ?? item.title;
        const sink = await sinkFor(input.descriptionUrl);
        decision = decideRendererPlayback(
          {
            container: item.container,
            videoCodec: item.videoCodec,
            height: item.height,
            bitrateKbps: null,
            mimeType: mimeForExtension(path.extname(item.path)),
          },
          sink,
          input.profile,
        );
        const share = ensureShare(ctx.session.user.id);
        const origin = (input.origin ?? '').replace(/\/$/, '');
        if (!/^https?:\/\/[^/]+$/.test(origin)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message:
              'A reachable Dockflow origin is required so the renderer can fetch the media (tailnet/LAN address).',
          });
        }
        mediaUrl =
          `${origin}/api/video/dlna/${share.token}/item/${item.id}` +
          (decision.mode === 'transcode' ? `?profile=${decision.profile.id}` : '');
        await soapCall(device.avTransportControlUrl, AV_TRANSPORT_SERVICE, 'SetAVTransportURI', {
          InstanceID: 0,
          CurrentURI: mediaUrl,
          CurrentURIMetaData: buildRendererMetadata(mediaUrl, {
            title,
            mimeType:
              decision.mode === 'transcode'
                ? decision.profile.mimeType
                : mimeForExtension(path.extname(item.path)),
            durationSec: item.durationSec,
            sizeBytes: decision.mode === 'direct' ? item.sizeBytes : null,
            width: item.width,
            height: item.height,
          }),
        });
      } else if (input.mediaUrl) {
        const url = await assertStreamUrlAllowed(input.mediaUrl);
        if (url.username || url.password) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Media URLs with embedded credentials are refused.',
          });
        }
        mediaUrl = url.toString();
        decision = {
          mode: 'direct' as const,
          profile: RENDERER_PROFILES[0]!,
          reason: 'External media URL handed to the renderer as-is.',
        };
        await soapCall(device.avTransportControlUrl, AV_TRANSPORT_SERVICE, 'SetAVTransportURI', {
          InstanceID: 0,
          CurrentURI: mediaUrl,
          CurrentURIMetaData: buildRendererMetadata(mediaUrl, {
            title,
            mimeType: mimeForExtension(path.extname(url.pathname)),
            durationSec: null,
            sizeBytes: null,
            width: null,
            height: null,
          }),
        });
      } else {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Pick a library item or a media URL to cast.',
        });
      }
      const play = rendererSoapCall('play');
      await soapCall(device.avTransportControlUrl, play.serviceType, play.action, play.args);
      return {
        renderer: device.friendlyName,
        title,
        mediaUrl,
        mode: decision.mode,
        profile: decision.profile.id,
        reason: decision.reason,
      };
    }),

  rendererControl: hostProcedure
    .input(
      z.object({
        descriptionUrl: urlInput,
        action: z.enum(['play', 'pause', 'stop', 'seek', 'volume', 'mute', 'unmute', 'status']),
        seekSec: z.number().min(0).max(86400).default(0),
        volume: z.number().int().min(0).max(100).default(50),
      }),
    )
    .mutation(async ({ input }) => {
      const device = await deviceFor(input.descriptionUrl);
      if (input.action !== 'status') {
        const call = rendererSoapCall(input.action, {
          seekSec: input.seekSec,
          volume: input.volume,
        });
        const controlUrl =
          call.serviceType === RENDERING_CONTROL_SERVICE
            ? device.renderingControlUrl
            : device.avTransportControlUrl;
        if (!controlUrl) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Device exposes no ${call.serviceType.split(':')[3]} service.`,
          });
        }
        await soapCall(controlUrl, call.serviceType, call.action, call.args);
      }
      const transport = device.avTransportControlUrl
        ? parseTransportInfo(
            await soapCall(device.avTransportControlUrl, AV_TRANSPORT_SERVICE, 'GetTransportInfo', {
              InstanceID: 0,
            }).catch((error: unknown) => {
              ignoreCaughtError(
                'renderer control in video cast',
                error,
                'optional remote data; the fallback renders without it',
              );
              return '';
            }),
          )
        : { state: null, status: null, speed: null };
      const position = device.avTransportControlUrl
        ? parsePositionInfo(
            await soapCall(device.avTransportControlUrl, AV_TRANSPORT_SERVICE, 'GetPositionInfo', {
              InstanceID: 0,
            }).catch((error: unknown) => {
              ignoreCaughtError(
                'renderer control in video cast',
                error,
                'optional remote data; the fallback renders without it',
              );
              return '';
            }),
          )
        : { trackUri: null, durationSec: null, positionSec: null };
      const volume = device.renderingControlUrl
        ? parseSoapValue(
            await soapCall(device.renderingControlUrl, RENDERING_CONTROL_SERVICE, 'GetVolume', {
              InstanceID: 0,
              Channel: 'Master',
            }).catch((error: unknown) => {
              ignoreCaughtError(
                'renderer control in video cast',
                error,
                'optional remote data; the fallback renders without it',
              );
              return '';
            }),
            'CurrentVolume',
          )
        : null;
      return {
        renderer: device.friendlyName,
        transport,
        position,
        volume: volume === null ? null : Number(volume),
      };
    }),

  dlnaShareCreate: hostProcedure
    .input(z.object({ ttlHours: z.number().int().min(1).max(720).default(24) }).prefault({}))
    .mutation(({ ctx, input }) => {
      const share = mintShare(ctx.session.user.id, input.ttlHours);
      return {
        token: share.token,
        devicePath: `/api/video/dlna/${share.token}/device.xml`,
        expiresAt: new Date(share.expiresAt).toISOString(),
      };
    }),

  dlnaShareRevoke: hostProcedure.mutation(({ ctx }) => {
    const token = shareByUser.get(ctx.session.user.id);
    if (token) {
      sharesByToken.delete(token);
      shareByUser.delete(ctx.session.user.id);
    }
    return { revoked: Boolean(token) };
  }),

  dlnaShareStatus: hostProcedure.query(({ ctx }) => {
    const token = shareByUser.get(ctx.session.user.id);
    const share = token ? liveShare(token) : null;
    return share
      ? {
          active: true,
          devicePath: `/api/video/dlna/${share.token}/device.xml`,
          expiresAt: new Date(share.expiresAt).toISOString(),
        }
      : { active: false, devicePath: null, expiresAt: null };
  }),
};

/**
 * Tokenised DLNA media-server surface. The token is the credential;
 * only the owner's non-missing library items are exposed.
 */
export async function handleDlnaRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match = /^\/api\/video\/dlna\/([A-Za-z0-9_-]+)\/(.+)$/.exec(url.pathname);
  if (!match) return null;
  const share = liveShare(match[1] ?? '');
  if (!share) return Response.json({ error: 'DLNA share expired or unknown' }, { status: 403 });
  const rest = match[2] ?? '';
  const base = `${url.origin}/api/video/dlna/${share.token}`;

  if (rest === 'device.xml') {
    return new Response(buildDeviceDescription(base, 'Dockflow Video Library', share.uuid), {
      headers: { 'content-type': 'text/xml; charset="utf-8"', 'cache-control': 'no-cache' },
    });
  }

  if (rest === 'connection-manager' || rest === 'connection-manager.xml') {
    return new Response(buildProtocolInfoSoapResponse(), {
      headers: { 'content-type': 'text/xml; charset="utf-8"' },
    });
  }

  if (rest === 'content-directory' || rest === 'content-directory.xml') {
    const rows = await libraryRows(share.userId).catch((error: unknown) => {
      ignoreCaughtError(
        'handle dlna request in video cast',
        error,
        'optional remote data; the fallback renders without it',
      );
      return [];
    });
    const body =
      request.method === 'POST'
        ? await request.text().catch((error: unknown) => {
            ignoreCaughtError(
              'rows in video cast',
              error,
              'unreadable response body is an expected probe outcome',
            );
            return '';
          })
        : '';
    const start = Number(parseSoapValue(body, 'StartingIndex') ?? 0) || 0;
    const countRaw = Number(parseSoapValue(body, 'RequestedCount') ?? 0) || 0;
    const page = rows.slice(start, countRaw > 0 ? start + countRaw : undefined);
    const didl = buildContentDirectoryDidl(
      page.map((row) => ({
        id: row.id,
        title: row.title,
        kind: row.kind,
        durationSec: row.durationSec,
        sizeBytes: row.sizeBytes,
        width: row.width,
        height: row.height,
        mimeType: mimeForExtension(path.extname(row.path)),
      })),
      (item) => `${base}/item/${item.id}`,
    );
    return new Response(buildBrowseSoapResponse(didl, page.length, rows.length), {
      headers: { 'content-type': 'text/xml; charset="utf-8"', 'cache-control': 'no-cache' },
    });
  }

  const itemMatch = /^item\/(\d+)$/.exec(rest);
  if (itemMatch) {
    const rows = await libraryRows(share.userId).catch((error: unknown) => {
      ignoreCaughtError(
        'body in video cast',
        error,
        'optional remote data; the fallback renders without it',
      );
      return [];
    });
    const item = rows.find((row) => row.id === Number(itemMatch[1]));
    if (!item) return Response.json({ error: 'unknown item' }, { status: 404 });
    const { abs } = resolveWorkspacePath(item.path);
    await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true }).catch(() => {
      throw new Error('forbidden');
    });
    const profileId = url.searchParams.get('profile');
    if (profileId && profileId !== 'original') {
      const profile = rendererProfileById(profileId);
      const proc = Bun.spawn([FFMPEG, ...buildRendererTranscodeArgs(abs, profile)], {
        stdout: 'pipe',
        stderr: 'ignore',
      });
      request.signal.addEventListener('abort', () => proc.kill());
      return new Response(proc.stdout, {
        headers: {
          'content-type': profile.mimeType,
          'transferMode.dlna.org': 'Streaming',
          'cache-control': 'no-cache',
        },
      });
    }
    const file = Bun.file(abs);
    if (!(await file.exists())) return Response.json({ error: 'file missing' }, { status: 404 });
    const headers: Record<string, string> = {
      'content-type': mimeForExtension(path.extname(item.path)),
      'accept-ranges': 'bytes',
      'transferMode.dlna.org': 'Streaming',
      'contentFeatures.dlna.org':
        'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000',
    };
    const range = request.headers.get('range');
    const rangeMatch = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
    if (rangeMatch) {
      const start = rangeMatch[1] ? Number(rangeMatch[1]) : 0;
      const end = rangeMatch[2] ? Math.min(Number(rangeMatch[2]), file.size - 1) : file.size - 1;
      if (start > end || start >= file.size) {
        return new Response(null, {
          status: 416,
          headers: { 'content-range': `bytes */${file.size}` },
        });
      }
      return new Response(file.slice(start, end + 1), {
        status: 206,
        headers: {
          ...headers,
          'content-range': `bytes ${start}-${end}/${file.size}`,
          'content-length': String(end - start + 1),
        },
      });
    }
    return new Response(file, {
      headers: { ...headers, 'content-length': String(file.size) },
    });
  }

  return Response.json({ error: 'not found' }, { status: 404 });
}
