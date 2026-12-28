/**
 * Video slice 33 (parity §36): access modules & protocols as data.
 * Every VLC access module carries an honest status; any URL/path
 * classifies to its module; raw access errors map to a human
 * message plus concrete actions (retry / edit URL / credentials).
 */

export type AccessStatus = 'ready' | 'partial' | 'host' | 'status-only';
export type AccessKind =
  'file' | 'network' | 'stream' | 'disc' | 'capture' | 'discovery' | 'archive';

export interface AccessModule {
  id: string;
  label: string;
  kind: AccessKind;
  status: AccessStatus;
  schemes: string[];
  note: string;
}

const mod = (
  id: string,
  label: string,
  kind: AccessKind,
  status: AccessStatus,
  schemes: string[],
  note: string,
): AccessModule => ({ id, label, kind, status, schemes, note });

export const ACCESS_MODULES: AccessModule[] = [
  mod('file', 'Local file', 'file', 'ready', ['file'], 'Host files via the open pipeline.'),
  mod(
    'http',
    'HTTP / HTTPS',
    'network',
    'ready',
    ['http', 'https'],
    'SSRF-guarded fetch + range streaming.',
  ),
  mod('ftp', 'FTP', 'network', 'partial', ['ftp'], 'Download-to-cache; no streaming seek.'),
  mod('sftp', 'SFTP', 'network', 'partial', ['sftp'], 'Via SSH hosts; download-to-cache.'),
  mod(
    'smb',
    'SMB / CIFS',
    'network',
    'host',
    ['smb', 'cifs'],
    'Mount on an SSH host, then open as file.',
  ),
  mod('nfs', 'NFS', 'network', 'host', ['nfs'], 'Mount on an SSH host, then open as file.'),
  mod(
    'webdav',
    'WebDAV',
    'network',
    'partial',
    ['webdav', 'dav', 'davs'],
    'HTTPS WebDAV download-to-cache.',
  ),
  mod('rtsp', 'RTSP', 'stream', 'ready', ['rtsp', 'rtsps'], 'Server pipeline restreams to HLS.'),
  mod(
    'rtmp',
    'RTMP / RTMPS',
    'stream',
    'ready',
    ['rtmp', 'rtmps'],
    'Server pipeline restreams to HLS.',
  ),
  mod('srt', 'SRT', 'stream', 'ready', ['srt'], 'Server pipeline restreams to HLS.'),
  mod(
    'rtp',
    'RTP / UDP / TCP',
    'stream',
    'ready',
    ['rtp', 'udp', 'tcp'],
    'Including multicast groups.',
  ),
  mod('hls', 'HLS', 'stream', 'ready', ['hls'], 'Variant/ladder introspection.'),
  mod('dash', 'DASH', 'stream', 'ready', ['dash', 'mpd'], 'Variant/ladder introspection.'),
  mod(
    'dvd',
    'DVD',
    'disc',
    'partial',
    ['dvd'],
    'Folders/ISO with IFO navigation; physical drive needs host.',
  ),
  mod(
    'bluray',
    'Blu-ray',
    'disc',
    'partial',
    ['bluray', 'bd'],
    'Folders/ISO with MPLS navigation; physical drive needs host.',
  ),
  mod(
    'cdda',
    'Audio CD',
    'disc',
    'partial',
    ['cdda'],
    'CUE/folder rips; physical drive needs host.',
  ),
  mod(
    'vcd',
    'VCD / SVCD',
    'disc',
    'partial',
    ['vcd', 'svcd'],
    'ISO/folder images; physical drive needs host.',
  ),
  mod(
    'v4l2',
    'V4L2 capture (Linux)',
    'capture',
    'status-only',
    ['v4l2'],
    'Needs host device access (Tauri/native).',
  ),
  mod(
    'dshow',
    'DirectShow capture (Windows)',
    'capture',
    'status-only',
    ['dshow'],
    'Needs host device access (Tauri/native).',
  ),
  mod(
    'avfoundation',
    'AVFoundation capture (macOS)',
    'capture',
    'status-only',
    ['avfoundation'],
    'Needs host device access (Tauri/native).',
  ),
  mod(
    'screen',
    'Screen capture',
    'capture',
    'partial',
    ['screen', 'x11grab', 'gdigrab'],
    'Browser display-media picker; OS chooses the window.',
  ),
  mod(
    'pulse',
    'PulseAudio capture',
    'capture',
    'status-only',
    ['pulse'],
    'Needs host audio access.',
  ),
  mod('alsa', 'ALSA capture', 'capture', 'status-only', ['alsa'], 'Needs host audio access.'),
  mod('wasapi', 'WASAPI capture', 'capture', 'status-only', ['wasapi'], 'Needs host audio access.'),
  mod(
    'upnp',
    'UPnP / DLNA discovery',
    'discovery',
    'partial',
    ['upnp', 'dlna'],
    'Server advertises; browsing LAN servers needs host multicast.',
  ),
  mod(
    'bonjour',
    'Bonjour / mDNS discovery',
    'discovery',
    'status-only',
    ['bonjour', 'mdns'],
    'Needs host multicast; tailnet peers via Remote.',
  ),
  mod(
    'podcast',
    'Podcast directory',
    'network',
    'ready',
    ['podcast', 'itpc'],
    'Feed access via directory section.',
  ),
  mod(
    'icecast',
    'Icecast directory',
    'network',
    'ready',
    ['icecast', 'icy'],
    'Directory + stream access.',
  ),
  mod(
    'archive',
    'Archive (zip/rar)',
    'archive',
    'partial',
    ['zip', 'rar'],
    'Classified; media entries open via extraction to cache.',
  ),
  mod('iso', 'ISO image', 'archive', 'partial', ['iso'], 'Disc images open via the disc pipeline.'),
];

export interface AccessClassification {
  module: AccessModule | null;
  scheme: string;
  /** URL with credentials stripped — safe to display/log. */
  displayUrl: string;
  hasCredentials: boolean;
  playable: boolean;
  reason: string;
}

const ARCHIVE_EXT = /\.(zip|rar|7z)$/i;
const ISO_EXT = /\.(iso|img)$/i;
const HLS_EXT = /\.m3u8(\?|$)/i;
const DASH_EXT = /\.mpd(\?|$)/i;

export function classifyAccess(raw: string): AccessClassification {
  const input = (raw ?? '').trim().slice(0, 4096);
  if (!input) {
    return {
      module: null,
      scheme: '',
      displayUrl: '',
      hasCredentials: false,
      playable: false,
      reason: 'Empty address.',
    };
  }
  const schemeMatch =
    /^([a-z][a-z0-9+.-]*):\/\//i.exec(input) ?? /^([a-z][a-z0-9+.-]*):/i.exec(input);
  let scheme = schemeMatch ? (schemeMatch[1] ?? '').toLowerCase() : 'file';
  if (scheme === 'http' || scheme === 'https') {
    if (HLS_EXT.test(input)) scheme = 'hls';
    else if (DASH_EXT.test(input)) scheme = 'dash';
  }
  if (scheme === 'file') {
    if (ARCHIVE_EXT.test(input)) scheme = 'zip';
    else if (ISO_EXT.test(input)) scheme = 'iso';
  }
  const found = ACCESS_MODULES.find((m) => m.schemes.includes(scheme)) ?? null;
  let displayUrl = input;
  let hasCredentials = false;
  try {
    const url = new URL(input);
    if (url.username || url.password) {
      hasCredentials = true;
      url.username = '';
      url.password = '';
      displayUrl = url.toString();
    }
  } catch {
    displayUrl = input.replace(/\/\/[^/@\s]+@/, '//');
    hasCredentials = displayUrl !== input;
  }
  if (!found) {
    return {
      module: null,
      scheme,
      displayUrl,
      hasCredentials,
      playable: false,
      reason: `No access module for “${scheme}”.`,
    };
  }
  const playable = found.status === 'ready' || found.status === 'partial';
  return {
    module: found,
    scheme,
    displayUrl,
    hasCredentials,
    playable,
    reason: playable ? found.note : `${found.label} is ${found.status}: ${found.note}`,
  };
}

export type AccessAction = 'retry' | 'edit-url' | 'credentials' | 'open-host' | 'none';

export interface AccessError {
  code: string;
  message: string;
  actions: AccessAction[];
}

const ERROR_RULES: Array<{ test: RegExp; code: string; message: string; actions: AccessAction[] }> =
  [
    {
      test: /401|403|unauthor|forbidden|auth/i,
      code: 'auth',
      message: 'The server refused access — credentials are missing or wrong.',
      actions: ['credentials', 'edit-url'],
    },
    {
      test: /404|not found|no such file/i,
      code: 'not-found',
      message: 'That address does not exist on the server.',
      actions: ['edit-url'],
    },
    {
      test: /timed? ?out|etimedout/i,
      code: 'timeout',
      message: 'The server took too long to answer.',
      actions: ['retry', 'edit-url'],
    },
    {
      test: /econnrefused|connection refused/i,
      code: 'refused',
      message: 'Connection refused — nothing is listening there.',
      actions: ['retry', 'edit-url'],
    },
    {
      test: /enotfound|dns|name resolution/i,
      code: 'dns',
      message: 'That host name could not be resolved.',
      actions: ['edit-url', 'retry'],
    },
    {
      test: /certificate|tls|ssl/i,
      code: 'tls',
      message: 'The TLS certificate could not be verified.',
      actions: ['edit-url'],
    },
    {
      test: /429|rate limit/i,
      code: 'rate-limit',
      message: 'The server is rate-limiting requests; wait and retry.',
      actions: ['retry'],
    },
    {
      test: /5\d\d|server error/i,
      code: 'server',
      message: 'The server reported an internal error.',
      actions: ['retry', 'edit-url'],
    },
    {
      test: /unsupported|no access module|protocol/i,
      code: 'unsupported',
      message: 'No access module handles this address.',
      actions: ['edit-url', 'open-host'],
    },
    {
      test: /permission|eacces/i,
      code: 'permission',
      message: 'Permission denied for that path.',
      actions: ['open-host', 'edit-url'],
    },
  ];

export function mapAccessError(raw: string): AccessError {
  const text = (raw ?? '').slice(0, 2000);
  const rule = ERROR_RULES.find((r) => r.test.test(text));
  if (rule) return { code: rule.code, message: rule.message, actions: [...rule.actions] };
  return {
    code: 'unknown',
    message: 'The stream could not be opened.',
    actions: ['retry', 'edit-url'],
  };
}

export function searchAccessModules(query: string): AccessModule[] {
  const q = (query ?? '').trim().toLowerCase();
  if (!q) return ACCESS_MODULES;
  return ACCESS_MODULES.filter((m) =>
    `${m.id} ${m.label} ${m.kind} ${m.status} ${m.schemes.join(' ')}`.toLowerCase().includes(q),
  );
}

export function accessSummary(): Record<AccessStatus, number> {
  const counts: Record<AccessStatus, number> = { ready: 0, partial: 0, host: 0, 'status-only': 0 };
  for (const m of ACCESS_MODULES) counts[m.status] += 1;
  return counts;
}
