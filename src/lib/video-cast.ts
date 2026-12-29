/**
 * Video slice 20 (parity §24): UPnP/DLNA discovery, renderer control
 * and Dockflow-as-DLNA-server documents, plus Chromecast/AirPlay
 * status. Pure engine shared by server procedures, the panel section
 * and unit tests; the server owns sockets, fetching and ffmpeg.
 * Contract: .agents/notes/plans/video-cast-dlna.md.
 */

// ----------------------------------------------------------------- SSDP ----

export const SSDP_MULTICAST_HOST = '239.255.255.250';
export const SSDP_PORT = 1900;

export const SSDP_SEARCH_TARGETS = [
  'urn:schemas-upnp-org:device:MediaRenderer:1',
  'urn:schemas-upnp-org:device:MediaServer:1',
  'urn:schemas-upnp-org:service:ContentDirectory:1',
  'urn:schemas-upnp-org:service:AVTransport:1',
] as const;

export function buildSsdpSearch(target: string, mxSec = 2): string {
  const mx = Math.min(5, Math.max(1, Math.round(mxSec)));
  return [
    'M-SEARCH * HTTP/1.1',
    `HOST: ${SSDP_MULTICAST_HOST}:${SSDP_PORT}`,
    'MAN: "ssdp:discover"',
    `MX: ${mx}`,
    `ST: ${target}`,
    'USER-AGENT: Dockflow/1.0 UPnP/1.0',
    '',
    '',
  ].join('\r\n');
}

export type SsdpDeviceKind =
  'media-renderer' | 'media-server' | 'content-directory' | 'av-transport' | 'other';

export function classifySsdpDevice(
  searchTarget: string | null,
  usn: string | null,
): SsdpDeviceKind {
  const text = `${searchTarget ?? ''} ${usn ?? ''}`;
  if (/MediaRenderer/i.test(text)) return 'media-renderer';
  if (/MediaServer/i.test(text)) return 'media-server';
  if (/ContentDirectory/i.test(text)) return 'content-directory';
  if (/AVTransport/i.test(text)) return 'av-transport';
  return 'other';
}

export interface SsdpResponse {
  location: string | null;
  server: string | null;
  searchTarget: string | null;
  usn: string | null;
}

/** One entry per physical device: USN identity wins, then location. */
export function dedupeSsdpResponses(responses: SsdpResponse[]): SsdpResponse[] {
  const seen = new Set<string>();
  const out: SsdpResponse[] = [];
  for (const response of responses) {
    if (!response.location) continue;
    const uuid = response.usn?.match(/uuid:([0-9a-f-]{8,})/i)?.[1]?.toLowerCase();
    const key = uuid ? `uuid:${uuid}` : `loc:${response.location}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(response);
  }
  return out;
}

// ----------------------------------------------------------------- SOAP ----

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&');
}

export const AV_TRANSPORT_SERVICE = 'urn:schemas-upnp-org:service:AVTransport:1';
export const RENDERING_CONTROL_SERVICE = 'urn:schemas-upnp-org:service:RenderingControl:1';
export const CONNECTION_MANAGER_SERVICE = 'urn:schemas-upnp-org:service:ConnectionManager:1';
export const CONTENT_DIRECTORY_SERVICE = 'urn:schemas-upnp-org:service:ContentDirectory:1';

export function buildSoapEnvelope(
  serviceType: string,
  action: string,
  args: Record<string, string | number>,
): string {
  const body = Object.entries(args)
    .map(([key, value]) => `<${key}>${escapeXml(String(value))}</${key}>`)
    .join('');
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" ' +
    's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
    `<s:Body><u:${action} xmlns:u="${serviceType}">${body}</u:${action}></s:Body></s:Envelope>`
  );
}

export function soapActionHeader(serviceType: string, action: string): string {
  return `"${serviceType}#${action}"`;
}

/** Text of the first `<tag>` (any namespace prefix), entity-decoded. */
export function parseSoapValue(xml: string, tag: string): string | null {
  const match = xml.match(
    new RegExp(`<(?:[\\w-]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`),
  );
  return match ? decodeXmlEntities((match[1] ?? '').trim()) : null;
}

export function parseSoapFault(xml: string): string | null {
  if (!/Fault/i.test(xml)) return null;
  const description = parseSoapValue(xml, 'errorDescription');
  const code = parseSoapValue(xml, 'errorCode');
  const faultString = parseSoapValue(xml, 'faultstring');
  if (description) return code ? `${description} (UPnP error ${code})` : description;
  return faultString;
}

// ------------------------------------------------------- renderer control ----

export function formatRelTime(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function parseRelTime(value: string | null): number | null {
  if (!value) return null;
  const parts = value.trim().split(':').map(Number);
  if (parts.length !== 3 || !parts.every(Number.isFinite)) return null;
  return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
}

export interface RendererMediaMetadata {
  title: string;
  mimeType: string;
  durationSec: number | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
}

/** DIDL-Lite metadata block SetAVTransportURI carries beside the URL. */
export function buildRendererMetadata(url: string, meta: RendererMediaMetadata): string {
  const resAttrs = [
    `protocolInfo="http-get:*:${escapeXml(meta.mimeType)}:*"`,
    meta.durationSec !== null ? `duration="${formatRelTime(meta.durationSec)}"` : '',
    meta.sizeBytes !== null ? `size="${meta.sizeBytes}"` : '',
    meta.width && meta.height ? `resolution="${meta.width}x${meta.height}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    '<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" ' +
    'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">' +
    `<item id="0" parentID="-1" restricted="1"><dc:title>${escapeXml(meta.title)}</dc:title>` +
    '<upnp:class>object.item.videoItem</upnp:class>' +
    `<res ${resAttrs}>${escapeXml(url)}</res></item></DIDL-Lite>`
  );
}

export type RendererAction =
  'play' | 'pause' | 'stop' | 'seek' | 'volume' | 'mute' | 'unmute' | 'status';

export function rendererSoapCall(
  action: Exclude<RendererAction, 'status'>,
  options: { seekSec?: number; volume?: number } = {},
): { serviceType: string; action: string; args: Record<string, string | number> } {
  switch (action) {
    case 'play':
      return {
        serviceType: AV_TRANSPORT_SERVICE,
        action: 'Play',
        args: { InstanceID: 0, Speed: 1 },
      };
    case 'pause':
      return { serviceType: AV_TRANSPORT_SERVICE, action: 'Pause', args: { InstanceID: 0 } };
    case 'stop':
      return { serviceType: AV_TRANSPORT_SERVICE, action: 'Stop', args: { InstanceID: 0 } };
    case 'seek':
      return {
        serviceType: AV_TRANSPORT_SERVICE,
        action: 'Seek',
        args: { InstanceID: 0, Unit: 'REL_TIME', Target: formatRelTime(options.seekSec ?? 0) },
      };
    case 'volume':
      return {
        serviceType: RENDERING_CONTROL_SERVICE,
        action: 'SetVolume',
        args: {
          InstanceID: 0,
          Channel: 'Master',
          DesiredVolume: Math.min(100, Math.max(0, Math.round(options.volume ?? 50))),
        },
      };
    case 'mute':
    case 'unmute':
      return {
        serviceType: RENDERING_CONTROL_SERVICE,
        action: 'SetMute',
        args: { InstanceID: 0, Channel: 'Master', DesiredMute: action === 'mute' ? 1 : 0 },
      };
  }
}

export interface TransportInfo {
  state: string | null;
  status: string | null;
  speed: string | null;
}

export function parseTransportInfo(xml: string): TransportInfo {
  return {
    state: parseSoapValue(xml, 'CurrentTransportState'),
    status: parseSoapValue(xml, 'CurrentTransportStatus'),
    speed: parseSoapValue(xml, 'CurrentSpeed'),
  };
}

export interface PositionInfo {
  trackUri: string | null;
  durationSec: number | null;
  positionSec: number | null;
}

export function parsePositionInfo(xml: string): PositionInfo {
  return {
    trackUri: parseSoapValue(xml, 'TrackURI'),
    durationSec: parseRelTime(parseSoapValue(xml, 'TrackDuration')),
    positionSec: parseRelTime(parseSoapValue(xml, 'RelTime')),
  };
}

// ------------------------------------------------------ renderer profiles ----

export interface SinkProtocol {
  mimeType: string;
  dlnaProfile: string | null;
}

/** Parse ConnectionManager GetProtocolInfo `<Sink>` protocolInfo list. */
export function parseSinkProtocolInfo(xml: string): SinkProtocol[] {
  const sink = parseSoapValue(xml, 'Sink');
  if (!sink) return [];
  const out: SinkProtocol[] = [];
  for (const entry of sink.split(',')) {
    const parts = entry.trim().split(':');
    if (parts.length < 3 || !parts[2] || parts[2] === '*') continue;
    const profile =
      parts
        .slice(3)
        .join(':')
        .match(/DLNA\.ORG_PN=([^;]+)/)?.[1] ?? null;
    out.push({ mimeType: parts[2].toLowerCase(), dlnaProfile: profile });
  }
  return out;
}

export interface RendererProfile {
  id: 'original' | '1080p' | '720p' | '480p' | 'audio';
  label: string;
  maxHeight: number | null;
  maxBitrateKbps: number | null;
  container: string;
  videoCodec: string | null;
  audioCodec: string;
  mimeType: string;
}

export const RENDERER_PROFILES: RendererProfile[] = [
  {
    id: 'original',
    label: 'Original (direct play)',
    maxHeight: null,
    maxBitrateKbps: null,
    container: 'source',
    videoCodec: null,
    audioCodec: 'source',
    mimeType: 'video/mp4',
  },
  {
    id: '1080p',
    label: '1080p H.264/AAC (MPEG-TS)',
    maxHeight: 1080,
    maxBitrateKbps: 12000,
    container: 'mpegts',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    mimeType: 'video/mpeg',
  },
  {
    id: '720p',
    label: '720p H.264/AAC (MPEG-TS)',
    maxHeight: 720,
    maxBitrateKbps: 6000,
    container: 'mpegts',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    mimeType: 'video/mpeg',
  },
  {
    id: '480p',
    label: '480p H.264/AAC (MPEG-TS)',
    maxHeight: 480,
    maxBitrateKbps: 2500,
    container: 'mpegts',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    mimeType: 'video/mpeg',
  },
  {
    id: 'audio',
    label: 'Audio only (AAC)',
    maxHeight: 0,
    maxBitrateKbps: 192,
    container: 'adts',
    videoCodec: null,
    audioCodec: 'aac',
    mimeType: 'audio/aac',
  },
];

export function rendererProfileById(id: string): RendererProfile {
  return (RENDERER_PROFILES.find((profile) => profile.id === id) ?? RENDERER_PROFILES[2])!;
}

const DIRECT_VIDEO_CODECS = new Set(['h264', 'hevc', 'mpeg2video', 'mpeg4', 'vp9', 'av1']);
const DIRECT_CONTAINERS: Record<string, string> = {
  mp4: 'video/mp4',
  mov: 'video/mp4',
  mkv: 'video/x-matroska',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
  ts: 'video/mpeg',
  m2ts: 'video/mpeg',
  mpg: 'video/mpeg',
  mpeg: 'video/mpeg',
  wmv: 'video/x-ms-wmv',
};

export function mimeForExtension(extension: string): string {
  const ext = extension.toLowerCase().replace(/^\./, '');
  return (
    DIRECT_CONTAINERS[ext] ??
    (
      {
        mp3: 'audio/mpeg',
        flac: 'audio/flac',
        m4a: 'audio/mp4',
        aac: 'audio/aac',
        ogg: 'audio/ogg',
        wav: 'audio/wav',
      } as Record<string, string>
    )[ext] ??
    'application/octet-stream'
  );
}

export interface RendererSource {
  container: string | null;
  videoCodec: string | null;
  height: number | null;
  bitrateKbps: number | null;
  mimeType: string;
}

export interface RendererDecision {
  mode: 'direct' | 'transcode';
  profile: RendererProfile;
  reason: string;
}

/**
 * Direct play when the renderer's sink list accepts the source mime
 * and the codec is a television codec; otherwise the smallest ladder
 * rung that fits the source height. An explicit profile always wins.
 */
export function decideRendererPlayback(
  source: RendererSource,
  sink: SinkProtocol[],
  requested: string,
): RendererDecision {
  if (requested !== 'auto') {
    const profile = rendererProfileById(requested);
    return profile.id === 'original'
      ? { mode: 'direct', profile, reason: 'Original profile requested: direct play.' }
      : { mode: 'transcode', profile, reason: `${profile.label} profile requested.` };
  }
  const mimeAccepted = sink.some(
    (entry) =>
      entry.mimeType === source.mimeType ||
      (entry.mimeType.endsWith('/*') && source.mimeType.startsWith(entry.mimeType.slice(0, -1))),
  );
  const codecOk = source.videoCodec !== null && DIRECT_VIDEO_CODECS.has(source.videoCodec);
  if (sink.length > 0 && mimeAccepted && codecOk) {
    return {
      mode: 'direct',
      profile: RENDERER_PROFILES[0]!,
      reason: `Renderer accepts ${source.mimeType} and ${source.videoCodec}: direct play.`,
    };
  }
  const height = source.height ?? 720;
  const profile = (
    height > 1080
      ? RENDERER_PROFILES[1]
      : height > 720
        ? RENDERER_PROFILES[1]
        : height > 480
          ? RENDERER_PROFILES[2]
          : RENDERER_PROFILES[3]
  )!;
  const reason =
    sink.length === 0
      ? 'Renderer sink list unavailable: transcoding to H.264/AAC MPEG-TS, the DLNA lowest common denominator.'
      : !codecOk
        ? `Source codec ${source.videoCodec ?? 'unknown'} is not a television codec: transcoding.`
        : `Renderer does not list ${source.mimeType}: transcoding.`;
  return { mode: 'transcode', profile, reason };
}

/** ffmpeg argv for one renderer transcode stream (stdout pipe). */
export function buildRendererTranscodeArgs(inputPath: string, profile: RendererProfile): string[] {
  const args = ['-hide_banner', '-loglevel', 'error', '-i', inputPath];
  if (profile.id === 'audio') {
    args.push('-vn', '-c:a', 'aac', '-b:a', '192k', '-f', 'adts', 'pipe:1');
    return args;
  }
  const height = profile.maxHeight ?? 720;
  args.push(
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-vf',
    `scale=-2:min(${height}\\,ih)`,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    '-maxrate',
    `${profile.maxBitrateKbps ?? 6000}k`,
    '-bufsize',
    `${(profile.maxBitrateKbps ?? 6000) * 2}k`,
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ac',
    '2',
    '-f',
    'mpegts',
    'pipe:1',
  );
  return args;
}

// ------------------------------------------------------- DLNA media server ----

export function dlnaClassForKind(kind: string): string {
  if (kind === 'show') return 'object.item.videoItem.videoBroadcast';
  return 'object.item.videoItem.movie';
}

export function buildDeviceDescription(baseUrl: string, name: string, uuid: string): string {
  const base = baseUrl.replace(/\/$/, '');
  const service = (type: string, id: string, control: string) =>
    `<service><serviceType>${type}</serviceType><serviceId>${id}</serviceId>` +
    `<controlURL>${base}/${control}</controlURL>` +
    `<eventSubURL>${base}/${control}/events</eventSubURL>` +
    `<SCPDURL>${base}/${control}.xml</SCPDURL></service>`;
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<root xmlns="urn:schemas-upnp-org:device-1-0">' +
    '<specVersion><major>1</major><minor>0</minor></specVersion>' +
    `<URLBase>${escapeXml(base)}/</URLBase>` +
    '<device>' +
    '<deviceType>urn:schemas-upnp-org:device:MediaServer:1</deviceType>' +
    `<friendlyName>${escapeXml(name)}</friendlyName>` +
    '<manufacturer>Dockflow</manufacturer>' +
    '<modelName>Dockflow Video Library</modelName>' +
    '<modelNumber>1</modelNumber>' +
    `<UDN>uuid:${escapeXml(uuid)}</UDN>` +
    '<dlna:X_DLNADOC xmlns:dlna="urn:schemas-dlna-org:device-1-0">DMS-1.50</dlna:X_DLNADOC>' +
    '<serviceList>' +
    service(
      CONTENT_DIRECTORY_SERVICE,
      'urn:upnp-org:serviceId:ContentDirectory',
      'content-directory',
    ) +
    service(
      CONNECTION_MANAGER_SERVICE,
      'urn:upnp-org:serviceId:ConnectionManager',
      'connection-manager',
    ) +
    '</serviceList></device></root>'
  );
}

export interface DlnaLibraryItem {
  id: number;
  title: string;
  kind: string;
  durationSec: number | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  mimeType: string;
}

/** DIDL-Lite for a Browse of the root container (the whole library). */
export function buildContentDirectoryDidl(
  items: DlnaLibraryItem[],
  itemUrl: (item: DlnaLibraryItem) => string,
): string {
  const entries = items
    .map((item) => {
      const resAttrs = [
        `protocolInfo="http-get:*:${escapeXml(item.mimeType)}:DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000"`,
        item.durationSec !== null ? `duration="${formatRelTime(item.durationSec)}"` : '',
        item.sizeBytes !== null ? `size="${item.sizeBytes}"` : '',
        item.width && item.height ? `resolution="${item.width}x${item.height}"` : '',
      ]
        .filter(Boolean)
        .join(' ');
      return (
        `<item id="item-${item.id}" parentID="0" restricted="1">` +
        `<dc:title>${escapeXml(item.title)}</dc:title>` +
        `<upnp:class>${dlnaClassForKind(item.kind)}</upnp:class>` +
        `<res ${resAttrs}>${escapeXml(itemUrl(item))}</res></item>`
      );
    })
    .join('');
  return (
    '<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" ' +
    'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">' +
    entries +
    '</DIDL-Lite>'
  );
}

export function buildBrowseSoapResponse(didl: string, returned: number, total: number): string {
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" ' +
    's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
    `<s:Body><u:BrowseResponse xmlns:u="${CONTENT_DIRECTORY_SERVICE}">` +
    `<Result>${escapeXml(didl)}</Result>` +
    `<NumberReturned>${returned}</NumberReturned>` +
    `<TotalMatches>${total}</TotalMatches>` +
    '<UpdateID>1</UpdateID></u:BrowseResponse></s:Body></s:Envelope>'
  );
}

export function buildProtocolInfoSoapResponse(): string {
  const source = [
    'http-get:*:video/mp4:*',
    'http-get:*:video/x-matroska:*',
    'http-get:*:video/mpeg:*',
    'http-get:*:video/webm:*',
    'http-get:*:audio/mpeg:*',
    'http-get:*:audio/aac:*',
  ].join(',');
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" ' +
    's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
    `<s:Body><u:GetProtocolInfoResponse xmlns:u="${CONNECTION_MANAGER_SERVICE}">` +
    `<Source>${escapeXml(source)}</Source><Sink></Sink>` +
    '</u:GetProtocolInfoResponse></s:Body></s:Envelope>'
  );
}

// ------------------------------------------------------------- cast status ----

export const CAST_STATUS = {
  chromecast:
    'Chromecast rides the browser Remote Playback / Presentation API where the shell exposes it (Chromium-family); the remote session owns queue, volume and seek there. No Cast SDK is bundled, so browsers without the API state it plainly.',
  airplay:
    'AirPlay uses the Safari playback-target picker where the browser exposes it; other browsers have no web AirPlay API and state it plainly.',
  dlnaRenderer:
    'DLNA renderers get full AVTransport control here: play, pause, stop, seek, volume, mute and status, with per-device transcode fallback.',
  dlnaServer:
    'Dockflow exposes the account library as a tokenised DLNA media server (device description, ContentDirectory browse, Range streaming, transcode profiles). The URL works wherever the Dockflow API is reachable (tailnet/LAN); Dockflow does not SSDP-advertise itself.',
} as const;
