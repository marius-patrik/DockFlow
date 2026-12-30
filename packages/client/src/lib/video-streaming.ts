/**
 * Video slice 15 (.agents/notes/plans/video-player.md): network-streaming
 * remainder (§15) + deinterlace/cadence/frame handling (§16).
 * Pure policy/parsing shared by server (digest auth, UPnP browse,
 * page-URL extraction, cadence probe, MCP) and panel (advanced-open
 * options, cache/reconnect settings, manual quality override).
 * No I/O here.
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';

// ------------------------------------------------------------- caching ----

export interface CacheSettings {
  liveMs: number;
  fileMs: number;
  discMs: number;
  networkMs: number;
}

export const DEFAULT_CACHE: CacheSettings = {
  liveMs: 1000,
  fileMs: 300,
  discMs: 300,
  networkMs: 1000,
};

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};

export function normalizeCacheSettings(
  input: PartialUndefined<CacheSettings> | null | undefined,
): CacheSettings {
  return {
    liveMs: clamp(input?.liveMs, 0, 60_000, DEFAULT_CACHE.liveMs),
    fileMs: clamp(input?.fileMs, 0, 60_000, DEFAULT_CACHE.fileMs),
    discMs: clamp(input?.discMs, 0, 60_000, DEFAULT_CACHE.discMs),
    networkMs: clamp(input?.networkMs, 0, 60_000, DEFAULT_CACHE.networkMs),
  };
}

/** Relay HLS window (2 s segments) implied by a network cache setting. */
export function relayWindowSegments(cacheMs: number): number {
  return Math.min(30, Math.max(3, Math.ceil(clamp(cacheMs, 0, 60_000, 1000) / 2000) + 3));
}

// ----------------------------------------------------------- reconnect ----

export interface ReconnectPolicy {
  maxRetries: number;
  baseDelayMs: number;
  capMs: number;
}

export const DEFAULT_RECONNECT: ReconnectPolicy = {
  maxRetries: 5,
  baseDelayMs: 1000,
  capMs: 30_000,
};

export function normalizeReconnectPolicy(
  input: PartialUndefined<ReconnectPolicy> | null | undefined,
): ReconnectPolicy {
  const baseDelayMs = clamp(input?.baseDelayMs, 100, 30_000, DEFAULT_RECONNECT.baseDelayMs);
  return {
    maxRetries: clamp(input?.maxRetries, 0, 20, DEFAULT_RECONNECT.maxRetries),
    baseDelayMs,
    capMs: Math.max(baseDelayMs, clamp(input?.capMs, 100, 120_000, DEFAULT_RECONNECT.capMs)),
  };
}

export interface ReconnectPlan {
  shouldRetry: boolean;
  delayMs: number;
  /** VOD resumes here; live rejoins at the edge instead. */
  resumeAtSec: number | null;
  seekToLiveEdge: boolean;
  giveUpReason: string | null;
}

export function reconnectPlan(
  attempt: number,
  policy: ReconnectPolicy,
  positionSec: number,
  live: boolean,
): ReconnectPlan {
  const p = normalizeReconnectPolicy(policy);
  if (attempt >= p.maxRetries) {
    return {
      shouldRetry: false,
      delayMs: 0,
      resumeAtSec: null,
      seekToLiveEdge: false,
      giveUpReason: `Gave up after ${p.maxRetries} reconnect attempts`,
    };
  }
  return {
    shouldRetry: true,
    delayMs: Math.min(p.capMs, p.baseDelayMs * 2 ** Math.max(0, attempt)),
    resumeAtSec: live ? null : Math.max(0, positionSec),
    seekToLiveEdge: live,
    giveUpReason: null,
  };
}

// -------------------------------------------------------- advanced open ----

export interface AdvancedOpenOptions {
  headers: Record<string, string>;
  proxyUrl: string | null;
  username: string | null;
  /** Password travels per-open only; never persisted by callers. */
  hasPassword: boolean;
}

const ADVANCED_HEADERS = new Set([
  'user-agent',
  'referer',
  'cookie',
  'authorization',
  'accept-language',
]);

export function normalizeAdvancedOpen(input: {
  headers?: Record<string, string> | null | undefined;
  referrer?: string | null | undefined;
  cookie?: string | null | undefined;
  userAgent?: string | null | undefined;
  proxyUrl?: string | null | undefined;
  username?: string | null | undefined;
  password?: string | null | undefined;
}): AdvancedOpenOptions {
  const headers: Record<string, string> = {};
  const put = (name: string, value: string | null | undefined) => {
    if (value && !/[\r\n]/.test(value)) headers[name] = value.slice(0, 1024);
  };
  for (const [key, value] of Object.entries(input.headers ?? {})) {
    const name = key.toLowerCase();
    if (ADVANCED_HEADERS.has(name)) put(name, value);
  }
  put('referer', input.referrer);
  put('cookie', input.cookie);
  put('user-agent', input.userAgent);
  let proxyUrl: string | null = null;
  if (input.proxyUrl?.trim()) {
    try {
      const url = new URL(input.proxyUrl.trim());
      if (['http:', 'https:', 'socks5:', 'socks5h:'].includes(url.protocol)) {
        proxyUrl = url.toString();
      }
    } catch (error) {
      ignoreCaughtError(
        'parse proxy url',
        error,
        'an unparseable URL is the invalid-input outcome',
      );
      proxyUrl = null;
    }
  }
  return {
    headers,
    proxyUrl,
    username: input.username?.trim() ? input.username.trim().slice(0, 256) : null,
    hasPassword: Boolean(input.password),
  };
}

// ---------------------------------------------------------- digest auth ----

export interface DigestChallenge {
  realm: string;
  nonce: string;
  qop: string | null;
  algorithm: string;
  opaque: string | null;
  stale: boolean;
}

/** Parse a `WWW-Authenticate: Digest …` header value. */
export function parseDigestChallenge(header: string): DigestChallenge | null {
  if (!/^\s*Digest\s/i.test(header)) return null;
  const params = new Map<string, string>();
  for (const match of header.matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]+))/g)) {
    params.set((match[1] ?? '').toLowerCase(), match[2] ?? match[3] ?? '');
  }
  const realm = params.get('realm');
  const nonce = params.get('nonce');
  if (!realm || !nonce) return null;
  const qops = (params.get('qop') ?? '').split(',').map((q) => q.trim());
  return {
    realm,
    nonce,
    qop: qops.includes('auth') ? 'auth' : (qops.find(Boolean) ?? null),
    algorithm: (params.get('algorithm') ?? 'MD5').toUpperCase(),
    opaque: params.get('opaque') ?? null,
    stale: params.get('stale')?.toLowerCase() === 'true',
  };
}

export function formatDigestAuthorization(parts: {
  username: string;
  realm: string;
  nonce: string;
  uri: string;
  response: string;
  qop: string | null;
  nc: string;
  cnonce: string;
  opaque: string | null;
  algorithm: string;
}): string {
  const quoted = (name: string, value: string) => `${name}="${value.replace(/"/g, '')}"`;
  const fields = [
    quoted('username', parts.username),
    quoted('realm', parts.realm),
    quoted('nonce', parts.nonce),
    quoted('uri', parts.uri),
    quoted('response', parts.response),
  ];
  if (parts.qop) {
    fields.push(`qop=${parts.qop}`, `nc=${parts.nc}`, quoted('cnonce', parts.cnonce));
  }
  if (parts.opaque) fields.push(quoted('opaque', parts.opaque));
  if (parts.algorithm && parts.algorithm !== 'MD5') fields.push(`algorithm=${parts.algorithm}`);
  return `Digest ${fields.join(', ')}`;
}

// ------------------------------------------------------ quality override ----

export interface QualityVariant {
  uri: string;
  bandwidth: number | null;
  width: number | null;
  height: number | null;
}

export interface QualityOverride {
  mode: 'auto' | 'cap' | 'exact';
  maxHeight: number | null;
  maxBandwidth: number | null;
  exactUri: string | null;
}

/**
 * Manual quality override over a probed HLS ladder: exact pins one
 * variant playlist; cap picks the best variant within the caps (and
 * yields Shaka ABR restrictions so adaptive switching stays under
 * them); auto imposes nothing.
 */
export function selectQualityVariant(
  variants: QualityVariant[],
  override: QualityOverride,
): {
  chosen: QualityVariant | null;
  restrictions: { maxHeight: number | null; maxBandwidth: number | null };
  note: string;
} {
  const restrictions = {
    maxHeight: override.mode === 'cap' ? override.maxHeight : null,
    maxBandwidth: override.mode === 'cap' ? override.maxBandwidth : null,
  };
  if (override.mode === 'auto' || variants.length === 0) {
    return { chosen: null, restrictions, note: 'Adaptive bitrate (no manual override)' };
  }
  if (override.mode === 'exact') {
    const chosen = variants.find((v) => v.uri === override.exactUri) ?? null;
    return {
      chosen,
      restrictions,
      note: chosen ? 'Pinned variant playlist' : 'Pinned variant no longer in the ladder',
    };
  }
  const within = variants.filter(
    (v) =>
      (override.maxHeight == null || (v.height ?? 0) <= override.maxHeight) &&
      (override.maxBandwidth == null || (v.bandwidth ?? 0) <= override.maxBandwidth),
  );
  const pool = within.length > 0 ? within : variants;
  const chosen = [...pool].sort(
    (a, b) => (b.height ?? 0) - (a.height ?? 0) || (b.bandwidth ?? 0) - (a.bandwidth ?? 0),
  )[0]!;
  return {
    chosen,
    restrictions,
    note:
      within.length > 0
        ? 'Best variant within the quality cap'
        : 'No variant within the cap; lowest available would exceed it, showing best match',
  };
}

// ------------------------------------------------------------------ SAP ----

export interface SapSession {
  name: string;
  address: string;
  port: number;
  media: string;
  codec: string | null;
  payloadType: number | null;
  clockRate: number | null;
  channels: number | null;
  url: string;
}

/** Parse an SAP-carried SDP announcement (one or more sessions). */
export function parseSapAnnouncement(text: string): SapSession[] {
  const sessions: SapSession[] = [];
  let name = '';
  let address = '';
  let media: { kind: string; port: number; payload: number | null } | null = null;
  let codec: string | null = null;
  let clockRate: number | null = null;
  let channels: number | null = null;
  const flush = () => {
    if (media && address) {
      sessions.push({
        name: name || 'SAP session',
        address,
        port: media.port,
        media: media.kind,
        codec,
        payloadType: media.payload,
        clockRate,
        channels,
        url: `rtp://${address}:${media.port}`,
      });
    }
    name = '';
    address = '';
    media = null;
    codec = null;
    clockRate = null;
    channels = null;
  };
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('v=')) flush();
    else if (line.startsWith('s=')) name = line.slice(2).trim();
    else if (line.startsWith('c=')) {
      const parts = line.slice(2).split(/\s+/);
      address = (parts[2] ?? '').split('/')[0] ?? '';
    } else if (line.startsWith('m=')) {
      const parts = line.slice(2).split(/\s+/);
      media = {
        kind: parts[0] ?? '',
        port: Number((parts[1] ?? '').split('/')[0]) || 0,
        payload: parts[3] !== undefined ? Number(parts[3]) : null,
      };
    } else if (line.startsWith('a=rtpmap:')) {
      const match = line.match(/^a=rtpmap:(\d+)\s+([^/\s]+)(?:\/(\d+))?(?:\/(\d+))?/);
      if (match) {
        codec = match[2] ?? '';
        clockRate = match[3] ? Number(match[3]) : null;
        channels = match[4] ? Number(match[4]) : null;
      }
    }
  }
  flush();
  return sessions.filter((s) => s.port > 0);
}

// ------------------------------------------------------------- page URLs ----

export type PageSite = 'youtube' | 'vimeo' | 'twitch' | 'dailymotion' | 'other';

export interface PageUrlInfo {
  site: PageSite;
  videoId: string | null;
  /** Extraction runs through yt-dlp server-side; rights stay the user's. */
  extractor: 'yt-dlp' | null;
  note: string;
}

export function classifyPageUrl(raw: string): PageUrlInfo | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch (error) {
    ignoreCaughtError(
      'classify page url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    const id =
      url.searchParams.get('v') ??
      (host === 'youtu.be'
        ? url.pathname.slice(1)
        : url.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)/)?.[1]) ??
      null;
    return {
      site: 'youtube',
      videoId: id,
      extractor: 'yt-dlp',
      note: 'YouTube page URL: formats extracted server-side with yt-dlp; no DRM circumvention, rights are yours to check.',
    };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    return {
      site: 'vimeo',
      videoId: url.pathname.match(/(\d+)/)?.[1] ?? null,
      extractor: 'yt-dlp',
      note: 'Vimeo page URL: formats extracted server-side with yt-dlp.',
    };
  }
  if (host === 'twitch.tv') {
    return {
      site: 'twitch',
      videoId: url.pathname.match(/videos\/(\d+)/)?.[1] ?? (url.pathname.slice(1) || null),
      extractor: 'yt-dlp',
      note: 'Twitch page URL: VOD/live formats extracted server-side with yt-dlp.',
    };
  }
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    return {
      site: 'dailymotion',
      videoId: url.pathname.match(/video\/([\w]+)/)?.[1] ?? null,
      extractor: 'yt-dlp',
      note: 'Dailymotion page URL: formats extracted server-side with yt-dlp.',
    };
  }
  return null;
}

// ----------------------------------------------------------------- UPnP ----

export interface UpnpDevice {
  friendlyName: string | null;
  manufacturer: string | null;
  modelName: string | null;
  deviceType: string | null;
  contentDirectoryControlUrl: string | null;
  avTransportControlUrl: string | null;
  renderingControlUrl: string | null;
  connectionManagerControlUrl: string | null;
}

const xmlTag = (xml: string, tag: string): string | null => {
  const match = xml.match(
    new RegExp(`<(?:[\\w-]+:)?${tag}[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`),
  );
  return match ? decodeXml((match[1] ?? '').trim()) : null;
};

export function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&');
}

export function parseUpnpDeviceDescription(xml: string, baseUrl: string): UpnpDevice {
  const serviceControl = (serviceType: string): string | null => {
    for (const block of xml.matchAll(/<service>([\s\S]*?)<\/service>/g)) {
      if (xmlTag(block[1] ?? '', 'serviceType')?.includes(serviceType)) {
        const control = xmlTag(block[1] ?? '', 'controlURL');
        if (control) {
          try {
            return new URL(control, baseUrl).toString();
          } catch {
            return control;
          }
        }
      }
    }
    return null;
  };
  return {
    friendlyName: xmlTag(xml, 'friendlyName'),
    manufacturer: xmlTag(xml, 'manufacturer'),
    modelName: xmlTag(xml, 'modelName'),
    deviceType: xmlTag(xml, 'deviceType'),
    contentDirectoryControlUrl: serviceControl('ContentDirectory'),
    avTransportControlUrl: serviceControl('AVTransport'),
    renderingControlUrl: serviceControl('RenderingControl'),
    connectionManagerControlUrl: serviceControl('ConnectionManager'),
  };
}

export interface UpnpItem {
  id: string;
  parentId: string | null;
  title: string;
  kind: 'container' | 'item';
  resourceUrl: string | null;
  mimeType: string | null;
  durationSec: number | null;
  sizeBytes: number | null;
  childCount: number | null;
}

/** Parse a DIDL-Lite browse result (containers + playable items). */
export function parseDidlLite(xml: string): UpnpItem[] {
  const items: UpnpItem[] = [];
  const attr = (attrs: string, name: string): string | null =>
    attrs.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? null;
  for (const match of xml.matchAll(/<(container|item)\s([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const [, kind, attrs = '', body = ''] = match;
    const res = body.match(/<res\s([^>]*)>([\s\S]*?)<\/res>/);
    const protocolInfo = res ? attr(res[1] ?? '', 'protocolInfo') : null;
    const duration = res ? attr(res[1] ?? '', 'duration') : null;
    const durationParts = duration?.split(':').map(Number);
    items.push({
      id: attr(attrs, 'id') ?? '',
      parentId: attr(attrs, 'parentID'),
      title: xmlTag(body, 'title') ?? '(untitled)',
      kind: kind as 'container' | 'item',
      resourceUrl: res ? decodeXml((res[2] ?? '').trim()) : null,
      mimeType: protocolInfo?.split(':')[2] ?? null,
      durationSec:
        durationParts && durationParts.length === 3 && durationParts.every(Number.isFinite)
          ? (durationParts[0] ?? 0) * 3600 + (durationParts[1] ?? 0) * 60 + (durationParts[2] ?? 0)
          : null,
      sizeBytes: res && attr(res[1] ?? '', 'size') ? Number(attr(res[1] ?? '', 'size')) : null,
      childCount: attr(attrs, 'childCount') ? Number(attr(attrs, 'childCount')) : null,
    });
  }
  return items;
}

/** Parse one SSDP M-SEARCH response into its description location. */
export function parseSsdpResponse(text: string): {
  location: string | null;
  server: string | null;
  searchTarget: string | null;
  usn: string | null;
} {
  const header = (name: string): string | null =>
    text.match(new RegExp(`^${name}:\\s*(.+)$`, 'im'))?.[1]?.trim() ?? null;
  return {
    location: header('location'),
    server: header('server'),
    searchTarget: header('st'),
    usn: header('usn'),
  };
}

// --------------------------------------------------------- frame handling ----

export interface CadenceInput {
  fieldOrder: string | null;
  avgFps: number | null;
  rFps: number | null;
  height: number | null;
}

export interface CadenceAnalysis {
  interlaced: boolean;
  fieldOrder: 'tff' | 'bff' | 'progressive' | 'unknown';
  variableFrameRate: boolean;
  telecineHint: boolean;
  fps: number | null;
  recommendation: string;
}

export function analyzeCadence(input: CadenceInput): CadenceAnalysis {
  const order = (input.fieldOrder ?? '').toLowerCase();
  const fieldOrder: CadenceAnalysis['fieldOrder'] =
    order === 'tt' || order === 'tb'
      ? 'tff'
      : order === 'bb' || order === 'bt'
        ? 'bff'
        : order === 'progressive'
          ? 'progressive'
          : 'unknown';
  const interlaced = fieldOrder === 'tff' || fieldOrder === 'bff';
  const fps = input.avgFps ?? input.rFps;
  const variableFrameRate =
    input.avgFps != null &&
    input.rFps != null &&
    input.rFps > 0 &&
    Math.abs(input.avgFps - input.rFps) / input.rFps > 0.02;
  // 23.976 film carried in a 29.97 stream is the classic 3:2 pulldown.
  const telecineHint = fps != null && Math.abs(fps - 29.97) < 0.05 && (input.height ?? 0) <= 576;
  return {
    interlaced,
    fieldOrder,
    variableFrameRate,
    telecineHint,
    fps,
    recommendation: interlaced
      ? `Interlaced (${fieldOrder.toUpperCase()}): deinterlace with bwdif${telecineHint ? ' or detelecine for film cadence' : ''}.`
      : variableFrameRate
        ? 'Variable frame rate: keep timestamps (vsync vfr) so sync is preserved.'
        : 'Progressive constant-rate video: no cadence correction needed.',
  };
}

export type DeinterlaceSetting = 'auto' | 'off' | string;

export function deinterlaceDecision(
  setting: DeinterlaceSetting,
  analysis: CadenceAnalysis,
): { mode: string; reason: string } {
  if (setting === 'off') return { mode: 'off', reason: 'Deinterlace disabled by override' };
  if (setting !== 'auto') return { mode: setting, reason: 'Manual deinterlace mode override' };
  if (analysis.interlaced) {
    return {
      mode: analysis.telecineHint ? 'detelecine' : 'bwdif',
      reason: `Auto-detected ${analysis.fieldOrder.toUpperCase()} interlace`,
    };
  }
  return { mode: 'off', reason: 'Auto: source is progressive, deinterlace not needed' };
}

export interface FrameFilterOptions {
  deinterlaceMode: string;
  fieldOrderOverride: 'auto' | 'tff' | 'bff';
  doubleRate: boolean;
  decimate: boolean;
  detelecine: boolean;
}

/**
 * ffmpeg filter chain for cadence correction: field-order override
 * (setfield + parity), double-rate bob (mode=1 sends one frame per
 * field), detelecine + decimation for pulldown removal.
 */
export function frameFilterChain(options: FrameFilterOptions): string[] {
  const filters: string[] = [];
  const parity =
    options.fieldOrderOverride === 'tff' ? 0 : options.fieldOrderOverride === 'bff' ? 1 : -1;
  if (options.fieldOrderOverride !== 'auto') {
    filters.push(`setfield=${options.fieldOrderOverride}`);
  }
  const mode = options.deinterlaceMode;
  if (mode === 'yadif' || mode === 'bwdif' || mode === 'w3fdif') {
    filters.push(
      `${mode}=mode=${options.doubleRate ? 'send_field' : 'send_frame'}:parity=${parity}:deint=all`,
    );
  } else if (mode !== 'off' && mode !== 'detelecine') {
    filters.push(mode);
  }
  if (options.detelecine || mode === 'detelecine') filters.push('detelecine');
  if (options.decimate) filters.push('mpdecimate', 'setpts=N/FRAME_RATE/TB');
  return filters;
}

export interface FramePolicy {
  action: 'keep' | 'drop' | 'duplicate';
  vsync: 'cfr' | 'vfr' | 'passthrough';
  reason: string;
}

/** Frame drop/duplicate policy under load — audio clock always wins. */
export function frameDropPolicy(input: {
  lateMs: number;
  queueDepth: number;
  audioDriftMs: number;
  variableFrameRate: boolean;
}): FramePolicy {
  const vsync = input.variableFrameRate ? 'vfr' : 'cfr';
  if (input.lateMs > 120 || input.queueDepth > 8) {
    return {
      action: 'drop',
      vsync,
      reason: 'Video is behind the audio clock; dropping frames to resync (audio never drifts)',
    };
  }
  if (input.lateMs < -80) {
    return {
      action: 'duplicate',
      vsync,
      reason: 'Video is ahead of the audio clock; duplicating a frame to hold sync',
    };
  }
  if (Math.abs(input.audioDriftMs) > 40) {
    return {
      action: 'keep',
      vsync,
      reason: 'Audio drift beyond 40 ms: resample-compensate audio, keep video frames',
    };
  }
  return { action: 'keep', vsync, reason: 'Within sync tolerance' };
}

export function avSyncCorrection(driftMs: number): {
  action: 'none' | 'resample' | 'resync';
  atempoFactor: number;
  audioFilter: string | null;
  reason: string;
} {
  if (Math.abs(driftMs) <= 20) {
    return {
      action: 'none',
      atempoFactor: 1,
      audioFilter: null,
      reason: 'Drift inaudible (≤20 ms)',
    };
  }
  if (Math.abs(driftMs) <= 200) {
    // Stretch/compress audio by up to 0.2% until drift is absorbed.
    const factor = driftMs > 0 ? 1.002 : 0.998;
    return {
      action: 'resample',
      atempoFactor: factor,
      audioFilter: `aresample=async=1:first_pts=0,atempo=${factor}`,
      reason: 'Gradual resample compensation against the audio clock',
    };
  }
  return {
    action: 'resync',
    atempoFactor: 1,
    audioFilter: 'aresample=async=1000:first_pts=0',
    reason: 'Drift too large to absorb: hard resync to the audio clock',
  };
}

export function refreshMatch(
  fps: number,
  refreshHz: number,
): { judder: boolean; repeatsPerSecond: number; verdict: string } {
  if (!(fps > 0) || !(refreshHz > 0)) {
    return { judder: false, repeatsPerSecond: 0, verdict: 'Unknown frame/refresh rate' };
  }
  const ratio = refreshHz / fps;
  const nearest = Math.round(ratio);
  const judder = Math.abs(ratio - nearest) > 0.02;
  return {
    judder,
    repeatsPerSecond: judder ? Math.round(Math.abs(refreshHz - nearest * fps)) : 0,
    verdict: judder
      ? `${fps} fps on a ${refreshHz} Hz display repeats frames unevenly (judder); matching the display to a multiple of the frame rate needs the native/Tauri shell.`
      : `${fps} fps divides evenly into ${refreshHz} Hz: smooth cadence.`,
  };
}

/** ffmpeg input args that recover from broadcast-TS timestamp jumps. */
export function timestampRecoveryArgs(discontinuitySec: number): string[] {
  if (!(discontinuitySec > 0.5)) return [];
  return [
    '-fflags',
    '+genpts+igndts',
    '-avoid_negative_ts',
    'make_zero',
    '-max_interleave_delta',
    '0',
  ];
}
