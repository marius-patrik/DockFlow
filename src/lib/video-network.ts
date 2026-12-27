/**
 * Video slice 5 (docs/plans/video-player.md §9.5): network breadth.
 * Pure classification + manifest/feed parsing shared by the server
 * (probe/relay decisions, MCP) and the panel (open-URL routing).
 * No I/O here — fetching lives in src/server/video-network.ts behind
 * the SSRF guard; ffmpeg relaying lives there too.
 */

export type StreamKind =
  | 'hls'
  | 'dash'
  | 'progressive'
  | 'rtsp'
  | 'rtmp'
  | 'srt'
  | 'rtp-udp'
  | 'ftp'
  | 'webdav'
  | 'podcast'
  | 'radio'
  | 'unsupported'
  | 'unknown';

export interface StreamClassification {
  kind: StreamKind;
  scheme: string;
  /** Playable by Shaka/<video> directly in the browser. */
  directPlayable: boolean;
  /** Needs the server ffmpeg relay (→ HLS) to play in the browser. */
  needsRelay: boolean;
  liveHint: boolean;
  label: string;
  /** Human reason when unsupported/unknown; null otherwise. */
  reason: string | null;
}

const RELAY_SCHEMES: Record<string, StreamKind> = {
  rtsp: 'rtsp',
  rtsps: 'rtsp',
  rtmp: 'rtmp',
  rtmps: 'rtmp',
  srt: 'srt',
  rtp: 'rtp-udp',
  udp: 'rtp-udp',
  tcp: 'rtp-udp',
  ftp: 'ftp',
  ftps: 'ftp',
  sftp: 'ftp',
};

const UNSUPPORTED_SCHEMES: Record<string, string> = {
  mms: 'MMS/MMSH is a legacy Microsoft protocol with no maintained open client; use the HTTP/HLS version of the stream if one exists.',
  mmsh: 'MMS/MMSH is a legacy Microsoft protocol with no maintained open client; use the HTTP/HLS version of the stream if one exists.',
  smb: 'SMB shares are reached through an SSH host (mount or SFTP) rather than a direct stream URL.',
  nfs: 'NFS exports are reached through an SSH host mount rather than a direct stream URL.',
  magnet: 'Magnet links are handled by the Music acquisition flow, not the video player.',
};

const MEDIA_EXTENSIONS =
  /\.(mp4|m4v|mov|webm|mkv|avi|mpg|mpeg|ts|m2ts|mp3|m4a|aac|ogg|oga|opus|flac|wav)(\?|#|$)/i;

/** Classify a stream/feed URL for routing: direct, relay, feed, or honest no. */
export function classifyStreamUrl(raw: string): StreamClassification {
  const input = raw.trim();
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return {
      kind: 'unknown',
      scheme: '',
      directPlayable: false,
      needsRelay: false,
      liveHint: false,
      label: 'Not a URL',
      reason: 'That does not parse as a URL. Paste a full stream URL including its scheme.',
    };
  }
  const scheme = url.protocol.replace(/:$/, '').toLowerCase();
  const path = url.pathname.toLowerCase();

  const unsupported = UNSUPPORTED_SCHEMES[scheme];
  if (unsupported) {
    return {
      kind: 'unsupported',
      scheme,
      directPlayable: false,
      needsRelay: false,
      liveHint: false,
      label: `${scheme.toUpperCase()} (unsupported)`,
      reason: unsupported,
    };
  }
  const relayKind = RELAY_SCHEMES[scheme];
  if (relayKind) {
    return {
      kind: relayKind,
      scheme,
      directPlayable: false,
      needsRelay: true,
      liveHint: relayKind !== 'ftp',
      label: `${scheme.toUpperCase()} stream (server relay)`,
      reason: null,
    };
  }
  if (scheme === 'http' || scheme === 'https' || scheme === 'webdav' || scheme === 'webdavs') {
    const webdav = scheme.startsWith('webdav');
    if (/\.m3u8(\?|#|$)/.test(path + url.search))
      return direct('hls', scheme, 'HLS stream', true);
    if (/\.mpd(\?|#|$)/.test(path + url.search))
      return direct('dash', scheme, 'DASH stream', true);
    if (/\.(rss|xml|atom)(\?|#|$)/.test(path) || /\/feed\/?$/.test(path))
      return {
        kind: 'podcast',
        scheme,
        directPlayable: false,
        needsRelay: false,
        liveHint: false,
        label: 'Podcast / RSS feed',
        reason: null,
      };
    if (/\.(pls|m3u)(\?|#|$)/.test(path))
      return {
        kind: 'radio',
        scheme,
        directPlayable: false,
        needsRelay: true,
        liveHint: true,
        label: 'Radio playlist (PLS/M3U)',
        reason: null,
      };
    if (MEDIA_EXTENSIONS.test(path))
      return webdav
        ? {
            kind: 'webdav',
            scheme,
            directPlayable: false,
            needsRelay: true,
            liveHint: false,
            label: 'WebDAV media (server relay)',
            reason: null,
          }
        : direct('progressive', scheme, 'Progressive HTTP media', false);
    // Extensionless http(s): could be a manifest, feed, or Icecast mount.
    // The server probe decides from content-type/body; default to relay-
    // capable progressive so radio mounts still play.
    return {
      kind: 'progressive',
      scheme,
      directPlayable: true,
      needsRelay: false,
      liveHint: true,
      label: 'HTTP stream (probe decides)',
      reason: null,
    };
  }
  return {
    kind: 'unknown',
    scheme,
    directPlayable: false,
    needsRelay: false,
    liveHint: false,
    label: `${scheme}:// (unknown)`,
    reason: `No access module for the ${scheme}:// scheme. Supported: http(s) HLS/DASH/progressive, rtsp, rtmp(s), srt, rtp/udp/tcp, ftp(s)/sftp, webdav.`,
  };
}

function direct(
  kind: StreamKind,
  scheme: string,
  label: string,
  liveHint: boolean,
): StreamClassification {
  return {
    kind,
    scheme,
    directPlayable: true,
    needsRelay: false,
    liveHint,
    label,
    reason: null,
  };
}

// ---------------------------------------------------------------- HLS ----

export interface HlsVariant {
  uri: string;
  bandwidth: number | null;
  averageBandwidth: number | null;
  width: number | null;
  height: number | null;
  codecs: string | null;
  frameRate: number | null;
  audioGroup: string | null;
  subtitlesGroup: string | null;
}

export interface HlsMediaRendition {
  type: string;
  groupId: string;
  name: string;
  language: string | null;
  uri: string | null;
  isDefault: boolean;
}

export interface HlsMaster {
  isMaster: boolean;
  isLive: boolean;
  variants: HlsVariant[];
  media: HlsMediaRendition[];
  targetDurationSec: number | null;
  segmentCount: number;
}

function parseAttributes(line: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const body = line.slice(line.indexOf(':') + 1);
  const pattern = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
  let match: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: standard regex walk
  while ((match = pattern.exec(body)) !== null) {
    attrs[match[1] as string] = (match[2] as string).replace(/^"|"$/g, '');
  }
  return attrs;
}

function resolveUri(uri: string, base: string): string {
  try {
    return new URL(uri, base).toString();
  } catch {
    return uri;
  }
}

/** Parse an HLS master or media playlist (variant/ladder introspection). */
export function parseHlsPlaylist(text: string, baseUrl: string): HlsMaster {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const variants: HlsVariant[] = [];
  const media: HlsMediaRendition[] = [];
  let targetDurationSec: number | null = null;
  let segmentCount = 0;
  let hasEndList = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const attrs = parseAttributes(line);
      const uri = lines.slice(i + 1).find((l) => l && !l.startsWith('#')) ?? '';
      const resolution = /(\d+)x(\d+)/.exec(attrs.RESOLUTION ?? '');
      variants.push({
        uri: resolveUri(uri, baseUrl),
        bandwidth: attrs.BANDWIDTH ? Number(attrs.BANDWIDTH) : null,
        averageBandwidth: attrs['AVERAGE-BANDWIDTH'] ? Number(attrs['AVERAGE-BANDWIDTH']) : null,
        width: resolution ? Number(resolution[1]) : null,
        height: resolution ? Number(resolution[2]) : null,
        codecs: attrs.CODECS ?? null,
        frameRate: attrs['FRAME-RATE'] ? Number(attrs['FRAME-RATE']) : null,
        audioGroup: attrs.AUDIO ?? null,
        subtitlesGroup: attrs.SUBTITLES ?? null,
      });
    } else if (line.startsWith('#EXT-X-MEDIA:')) {
      const attrs = parseAttributes(line);
      media.push({
        type: attrs.TYPE ?? '',
        groupId: attrs['GROUP-ID'] ?? '',
        name: attrs.NAME ?? '',
        language: attrs.LANGUAGE ?? null,
        uri: attrs.URI ? resolveUri(attrs.URI, baseUrl) : null,
        isDefault: attrs.DEFAULT === 'YES',
      });
    } else if (line.startsWith('#EXT-X-TARGETDURATION:')) {
      targetDurationSec = Number(line.split(':')[1]) || null;
    } else if (line.startsWith('#EXTINF:')) {
      segmentCount++;
    } else if (line === '#EXT-X-ENDLIST') {
      hasEndList = true;
    }
  }
  return {
    isMaster: variants.length > 0,
    isLive: !hasEndList,
    variants: variants.sort((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0)),
    media,
    targetDurationSec,
    segmentCount,
  };
}

// --------------------------------------------------------------- DASH ----

export interface DashRepresentation {
  id: string;
  bandwidth: number | null;
  width: number | null;
  height: number | null;
  codecs: string | null;
  mimeType: string | null;
}

export interface DashManifest {
  isLive: boolean;
  durationSec: number | null;
  representations: DashRepresentation[];
}

/** Parse ISO-8601 duration (PT1H2M3.5S) to seconds. */
export function parseIsoDuration(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/.exec(value.trim());
  if (!match) return null;
  const [, d, h, m, s] = match;
  return Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0);
}

function xmlAttr(tag: string, name: string): string | null {
  const match = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return match ? (match[1] as string) : null;
}

/** Parse a DASH MPD: live/static, duration, representation ladder. */
export function parseDashMpd(text: string): DashManifest {
  const mpdTag = /<MPD\b[^>]*>/.exec(text)?.[0] ?? '';
  const representations: DashRepresentation[] = [];
  const setPattern = /<AdaptationSet\b([^>]*)>([\s\S]*?)<\/AdaptationSet>/g;
  let set: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: standard regex walk
  while ((set = setPattern.exec(text)) !== null) {
    const setAttrs = set[1] as string;
    const repPattern = /<Representation\b([^>]*?)\/?>/g;
    let rep: RegExpExecArray | null;
    // biome-ignore lint/suspicious/noAssignInExpressions: standard regex walk
    while ((rep = repPattern.exec(set[2] as string)) !== null) {
      const attrs = rep[1] as string;
      representations.push({
        id: xmlAttr(attrs, 'id') ?? '',
        bandwidth: xmlAttr(attrs, 'bandwidth') ? Number(xmlAttr(attrs, 'bandwidth')) : null,
        width: xmlAttr(attrs, 'width') ? Number(xmlAttr(attrs, 'width')) : null,
        height: xmlAttr(attrs, 'height') ? Number(xmlAttr(attrs, 'height')) : null,
        codecs: xmlAttr(attrs, 'codecs') ?? xmlAttr(setAttrs, 'codecs'),
        mimeType: xmlAttr(attrs, 'mimeType') ?? xmlAttr(setAttrs, 'mimeType'),
      });
    }
  }
  return {
    isLive: xmlAttr(mpdTag, 'type') === 'dynamic',
    durationSec: parseIsoDuration(xmlAttr(mpdTag, 'mediaPresentationDuration')),
    representations: representations.sort((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0)),
  };
}

// ------------------------------------------------------------ podcast ----

export interface PodcastEpisode {
  title: string;
  url: string;
  type: string | null;
  durationSec: number | null;
  publishedAt: string | null;
  guid: string | null;
}

export interface PodcastFeed {
  title: string;
  description: string | null;
  episodes: PodcastEpisode[];
}

export function decodeXmlEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&')
    .trim();
}

function xmlText(block: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(block);
  return match ? decodeXmlEntities(match[1] as string) : null;
}

/** Parse itunes:duration (HH:MM:SS, MM:SS, or plain seconds). */
export function parseFeedDuration(value: string | null): number | null {
  if (!value) return null;
  const parts = value.split(':').map(Number);
  if (parts.some((p) => Number.isNaN(p))) return null;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

/** Parse an RSS/Atom podcast feed into playable episodes (enclosures). */
export function parsePodcastFeed(xml: string): PodcastFeed {
  const channelHead = xml.split(/<item[\s>]/)[0] ?? xml;
  const episodes: PodcastEpisode[] = [];
  const itemPattern = /<item\b[^>]*>([\s\S]*?)<\/item>/g;
  let item: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: standard regex walk
  while ((item = itemPattern.exec(xml)) !== null) {
    const block = item[1] as string;
    const enclosure = /<enclosure\b([^>]*?)\/?>/.exec(block)?.[1] ?? '';
    const url = xmlAttr(enclosure, 'url');
    if (!url) continue;
    episodes.push({
      title: xmlText(block, 'title') ?? 'Untitled episode',
      url: decodeXmlEntities(url),
      type: xmlAttr(enclosure, 'type'),
      durationSec: parseFeedDuration(xmlText(block, 'itunes:duration')),
      publishedAt: xmlText(block, 'pubDate'),
      guid: xmlText(block, 'guid'),
    });
  }
  // Atom fallback: <entry> with <link rel="enclosure" href=…>
  if (episodes.length === 0) {
    const entryPattern = /<entry\b[^>]*>([\s\S]*?)<\/entry>/g;
    let entry: RegExpExecArray | null;
    // biome-ignore lint/suspicious/noAssignInExpressions: standard regex walk
    while ((entry = entryPattern.exec(xml)) !== null) {
      const block = entry[1] as string;
      const link = /<link\b([^>]*rel="enclosure"[^>]*?)\/?>/.exec(block)?.[1] ?? '';
      const url = xmlAttr(link, 'href');
      if (!url) continue;
      episodes.push({
        title: xmlText(block, 'title') ?? 'Untitled episode',
        url: decodeXmlEntities(url),
        type: xmlAttr(link, 'type'),
        durationSec: null,
        publishedAt: xmlText(block, 'published') ?? xmlText(block, 'updated'),
        guid: xmlText(block, 'id'),
      });
    }
  }
  return {
    title: xmlText(channelHead, 'title') ?? 'Podcast feed',
    description: xmlText(channelHead, 'description'),
    episodes,
  };
}

// -------------------------------------------------------------- radio ----

export interface RadioStation {
  name: string;
  url: string;
  genre: string | null;
  bitrateKbps: number | null;
  codec: string | null;
}

/** Parse an Icecast YP directory (yp.xml) station list. */
export function parseIcecastDirectory(xml: string): RadioStation[] {
  const stations: RadioStation[] = [];
  const pattern = /<entry>([\s\S]*?)<\/entry>/g;
  let entry: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: standard regex walk
  while ((entry = pattern.exec(xml)) !== null) {
    const block = entry[1] as string;
    const url = xmlText(block, 'listen_url');
    const name = xmlText(block, 'server_name');
    if (!url || !name) continue;
    const bitrate = xmlText(block, 'bitrate');
    stations.push({
      name,
      url,
      genre: xmlText(block, 'genre'),
      bitrateKbps: bitrate ? Number(bitrate) || null : null,
      codec: xmlText(block, 'server_type'),
    });
  }
  return stations;
}

/** Parse a PLS radio playlist to its first stream URL. */
export function parsePlsPlaylist(text: string): string | null {
  const match = /^File1=(.+)$/m.exec(text);
  return match ? (match[1] as string).trim() : null;
}

/** Parse an M3U radio playlist to its first stream URL. */
export function parseM3uPlaylist(text: string): string | null {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) return trimmed;
  }
  return null;
}

// ------------------------------------------------------- errors/retry ----

export interface NetworkErrorInfo {
  message: string;
  retryable: boolean;
  action: 'retry' | 'edit-url' | 'check-credentials' | 'none';
}

/** Map a fetch/ffmpeg failure to a human message with a next action. */
export function mapNetworkError(raw: string): NetworkErrorInfo {
  const text = raw.toLowerCase();
  if (/401|403|unauthorized|forbidden|authentication/.test(text))
    return {
      message: 'The stream refused access — it likely needs credentials or a referrer/cookie header.',
      retryable: false,
      action: 'check-credentials',
    };
  if (/404|not found/.test(text))
    return {
      message: 'The stream URL was not found (404). Check the URL is current.',
      retryable: false,
      action: 'edit-url',
    };
  if (/timed? ?out|etimedout|deadline/.test(text))
    return {
      message: 'The stream server did not answer in time.',
      retryable: true,
      action: 'retry',
    };
  if (/econnrefused|connection refused/.test(text))
    return {
      message: 'Connection refused — the host is reachable but nothing is streaming on that port.',
      retryable: true,
      action: 'retry',
    };
  if (/enotfound|getaddrinfo|name or service/.test(text))
    return {
      message: 'The stream host name could not be resolved.',
      retryable: false,
      action: 'edit-url',
    };
  if (/certificate|tls|ssl/.test(text))
    return {
      message: 'TLS verification failed for the stream host.',
      retryable: false,
      action: 'edit-url',
    };
  if (/invalid data|moov atom|unsupported codec|decoder/.test(text))
    return {
      message: 'The stream answered but its media format could not be decoded.',
      retryable: false,
      action: 'none',
    };
  return {
    message: `Stream failed: ${raw.slice(0, 200)}`,
    retryable: true,
    action: 'retry',
  };
}

/** Exponential reconnect backoff, capped; attempt is 1-based. */
export function reconnectDelayMs(attempt: number, baseMs = 1000, capMs = 30_000): number {
  const exponent = Math.max(0, Math.min(attempt - 1, 10));
  return Math.min(capMs, baseMs * 2 ** exponent);
}
