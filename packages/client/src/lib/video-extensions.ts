import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { parsePodcastFeed } from './video-network';

/**
 * Video slice 21 (parity §25): declarative extension manifests — the
 * sandboxed Lua-extension equivalent. An extension is data: URL
 * matchers plus one capability block (source template, playlist/feed
 * shape, metadata endpoint, or an allowlisted ffmpeg filter preset).
 * Nothing here executes code, reads files, or builds a non-http(s)
 * URL; fetching and filtering happen server-side behind the existing
 * SSRF guard and filter allowlist.
 */

export const EXTENSION_KINDS = ['source', 'filter', 'playlist-parser', 'metadata-fetcher'] as const;
export type ExtensionKind = (typeof EXTENSION_KINDS)[number];

export const PLAYLIST_FORMATS = ['rss', 'atom', 'json', 'm3u', 'pls'] as const;
export type PlaylistFormat = (typeof PLAYLIST_FORMATS)[number];

export interface ExtensionMatch {
  hosts?: string[] | undefined;
  pathSuffixes?: string[] | undefined;
  urlIncludes?: string[] | undefined;
}

export interface VideoExtension {
  id: string;
  name: string;
  version: string;
  kind: ExtensionKind;
  description: string;
  builtin: boolean;
  match: ExtensionMatch;
  playlist?:
    | {
        format: PlaylistFormat;
        itemsPath?: string | undefined;
        urlField?: string | undefined;
        titleField?: string | undefined;
      }
    | undefined;
  metadata?: { endpoint: string; provides: 'poster' | 'subtitles' | 'both' } | undefined;
  filter?: { chain: string } | undefined;
  source?: { urlTemplate: string } | undefined;
}

export interface ExtensionState {
  userExtensions: VideoExtension[];
  disabledBuiltinIds: string[];
}

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

/** ffmpeg filters a preset may name: pure pixel transforms only. */
export const FILTER_ALLOWLIST = new Set([
  'eq',
  'hue',
  'curves',
  'colorbalance',
  'vibrance',
  'unsharp',
  'boxblur',
  'gblur',
  'hqdn3d',
  'nlmeans',
  'bilateral',
  'format',
  'negate',
  'fade',
  'vignette',
  'noise',
  'edgedetect',
  'emboss',
  'sepia',
  'grayscale',
  'chromashift',
  'rgbashift',
  'lenscorrection',
  'deband',
  'gradfun',
]);

const FILTER_ARG = /^[A-Za-z0-9_.:=|+-]+$/;

export function validateFilterChain(chain: unknown): {
  ok: boolean;
  chain: string;
  error: string | null;
} {
  if (typeof chain !== 'string' || chain.trim().length === 0)
    return { ok: false, chain: '', error: 'Filter chain is empty' };
  if (chain.length > 512) return { ok: false, chain: '', error: 'Filter chain is too long' };
  if (/[;'"`$\\<>]/.test(chain))
    return { ok: false, chain: '', error: 'Filter chain contains refused characters' };
  const parts = chain
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0 || parts.length > 12)
    return { ok: false, chain: '', error: 'Filter chain must hold 1-12 filters' };
  for (const part of parts) {
    const name = (part.split('=')[0] ?? '').trim().toLowerCase();
    if (!FILTER_ALLOWLIST.has(name))
      return { ok: false, chain: '', error: `Filter "${name}" is not in the allowlist` };
    const args = part.slice(name.length + 1);
    if (part.includes('=') && !FILTER_ARG.test(args))
      return { ok: false, chain: '', error: `Filter "${name}" has refused arguments` };
  }
  return { ok: true, chain: parts.join(','), error: null };
}

function templateError(template: unknown, placeholder: string, label: string): string | null {
  if (typeof template !== 'string' || template.length === 0 || template.length > 2048)
    return `${label} template is missing or too long`;
  if (!template.includes(placeholder)) return `${label} template must contain ${placeholder}`;
  const probe = template.replaceAll(placeholder, 'probe').replaceAll('{year}', '2000');
  let url: URL;
  try {
    url = new URL(probe);
  } catch (error) {
    ignoreCaughtError(
      'validate extension url template',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return `${label} template is not a valid URL`;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    return `${label} template must be http(s)`;
  if (url.username || url.password) return `${label} template must not embed credentials`;
  return null;
}

function stringList(value: unknown, cap: number, maxLength: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value
    .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    .map((entry) => entry.trim().toLowerCase().slice(0, maxLength))
    .slice(0, cap);
  return out.length > 0 ? out : undefined;
}

export function validateExtensionManifest(input: unknown): {
  ok: boolean;
  extension: VideoExtension | null;
  errors: string[];
} {
  const errors: string[] = [];
  if (typeof input !== 'object' || input === null)
    return { ok: false, extension: null, errors: ['Manifest must be a JSON object'] };
  const raw = input as Record<string, unknown>;
  const id = typeof raw.id === 'string' ? raw.id.trim().toLowerCase() : '';
  if (!ID_PATTERN.test(id)) errors.push('id must be a lowercase slug (a-z, 0-9, -)');
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : '';
  if (!name) errors.push('name is required');
  const version = typeof raw.version === 'string' ? raw.version.trim() : '';
  if (!VERSION_PATTERN.test(version)) errors.push('version must look like 1.0.0');
  const kind = raw.kind as ExtensionKind;
  if (!EXTENSION_KINDS.includes(kind))
    errors.push(`kind must be one of ${EXTENSION_KINDS.join(', ')}`);
  const description =
    typeof raw.description === 'string' ? raw.description.trim().slice(0, 500) : '';
  const rawMatch = (typeof raw.match === 'object' && raw.match !== null ? raw.match : {}) as Record<
    string,
    unknown
  >;
  const match: ExtensionMatch = {
    hosts: stringList(rawMatch.hosts, 32, 253),
    pathSuffixes: stringList(rawMatch.pathSuffixes, 32, 64),
    urlIncludes: stringList(rawMatch.urlIncludes, 32, 128),
  };
  const extension: VideoExtension = {
    id,
    name,
    version,
    kind,
    description,
    builtin: false,
    match,
  };
  if (kind === 'playlist-parser') {
    const block = (
      typeof raw.playlist === 'object' && raw.playlist !== null ? raw.playlist : {}
    ) as Record<string, unknown>;
    const format = block.format as PlaylistFormat;
    if (!PLAYLIST_FORMATS.includes(format))
      errors.push(`playlist.format must be one of ${PLAYLIST_FORMATS.join(', ')}`);
    else
      extension.playlist = {
        format,
        itemsPath: typeof block.itemsPath === 'string' ? block.itemsPath.slice(0, 128) : undefined,
        urlField: typeof block.urlField === 'string' ? block.urlField.slice(0, 64) : undefined,
        titleField:
          typeof block.titleField === 'string' ? block.titleField.slice(0, 64) : undefined,
      };
    if (!match.hosts && !match.pathSuffixes && !match.urlIncludes)
      errors.push('playlist-parser needs a match (hosts, pathSuffixes or urlIncludes)');
  }
  if (kind === 'metadata-fetcher') {
    const block = (
      typeof raw.metadata === 'object' && raw.metadata !== null ? raw.metadata : {}
    ) as Record<string, unknown>;
    const error = templateError(block.endpoint, '{title}', 'metadata endpoint');
    if (error) errors.push(error);
    const provides = block.provides;
    if (provides !== 'poster' && provides !== 'subtitles' && provides !== 'both')
      errors.push('metadata.provides must be poster, subtitles or both');
    else if (!error) extension.metadata = { endpoint: block.endpoint as string, provides };
  }
  if (kind === 'filter') {
    const block = (
      typeof raw.filter === 'object' && raw.filter !== null ? raw.filter : {}
    ) as Record<string, unknown>;
    const checked = validateFilterChain(block.chain);
    if (!checked.ok) errors.push(checked.error ?? 'Invalid filter chain');
    else extension.filter = { chain: checked.chain };
  }
  if (kind === 'source') {
    const block = (
      typeof raw.source === 'object' && raw.source !== null ? raw.source : {}
    ) as Record<string, unknown>;
    const error = templateError(block.urlTemplate, '{query}', 'source');
    if (error) errors.push(error);
    else extension.source = { urlTemplate: block.urlTemplate as string };
  }
  return { ok: errors.length === 0, extension: errors.length === 0 ? extension : null, errors };
}

export const BUILTIN_EXTENSIONS: VideoExtension[] = [
  {
    id: 'dockflow-rss-feed',
    name: 'RSS / Atom feed resolver',
    version: '1.0.0',
    kind: 'playlist-parser',
    builtin: true,
    description: 'Podcast and video feeds: enclosures become playable items.',
    match: { pathSuffixes: ['.xml', '.rss', '.atom'], urlIncludes: ['/feed', 'rss'] },
    playlist: { format: 'rss' },
  },
  {
    id: 'dockflow-m3u-playlist',
    name: 'M3U / PLS playlist resolver',
    version: '1.0.0',
    kind: 'playlist-parser',
    builtin: true,
    description: 'Extended M3U and PLS playlists become a queue of stream URLs.',
    match: { pathSuffixes: ['.m3u', '.m3u8', '.pls'] },
    playlist: { format: 'm3u' },
  },
  {
    id: 'dockflow-json-playlist',
    name: 'JSON playlist resolver',
    version: '1.0.0',
    kind: 'playlist-parser',
    builtin: true,
    description: 'JSON arrays of {title, url} (or items/results wrappers) become a queue.',
    match: { pathSuffixes: ['.json'] },
    playlist: { format: 'json' },
  },
  {
    id: 'dockflow-filter-warm-film',
    name: 'Warm film look',
    version: '1.0.0',
    kind: 'filter',
    builtin: true,
    description: 'Warm colour balance with a soft vignette.',
    match: {},
    filter: { chain: 'colorbalance=rs=0.08:gs=0.02:bs=-0.08,vignette=angle=0.6' },
  },
  {
    id: 'dockflow-filter-mono',
    name: 'Monochrome',
    version: '1.0.0',
    kind: 'filter',
    builtin: true,
    description: 'Desaturated high-contrast black and white.',
    match: {},
    filter: { chain: 'hue=s=0,eq=contrast=1.12' },
  },
  {
    id: 'dockflow-filter-denoise-sharpen',
    name: 'Denoise + sharpen',
    version: '1.0.0',
    kind: 'filter',
    builtin: true,
    description: 'Temporal denoise followed by a light unsharp mask.',
    match: {},
    filter: { chain: 'hqdn3d=3:2:6:4,unsharp=5:5:0.6' },
  },
];

export function normalizeExtensionState(input: unknown): ExtensionState {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const byId = new Map<string, VideoExtension>();
  if (Array.isArray(raw.userExtensions)) {
    for (const entry of raw.userExtensions.slice(0, 64)) {
      const checked = validateExtensionManifest(entry);
      if (checked.ok && checked.extension) byId.set(checked.extension.id, checked.extension);
    }
  }
  const builtinIds = new Set(BUILTIN_EXTENSIONS.map((ext) => ext.id));
  const disabledBuiltinIds = Array.isArray(raw.disabledBuiltinIds)
    ? [
        ...new Set(
          raw.disabledBuiltinIds.filter(
            (entry): entry is string => typeof entry === 'string' && builtinIds.has(entry),
          ),
        ),
      ]
    : [];
  return { userExtensions: [...byId.values()], disabledBuiltinIds };
}

export function activeExtensions(state: ExtensionState): VideoExtension[] {
  const disabled = new Set(state.disabledBuiltinIds);
  return [...BUILTIN_EXTENSIONS.filter((ext) => !disabled.has(ext.id)), ...state.userExtensions];
}

function matchScore(ext: VideoExtension, url: URL): number {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase();
  const whole = url.toString().toLowerCase();
  let score = 0;
  if (ext.match.hosts?.some((entry) => host === entry || host.endsWith(`.${entry}`))) score = 3;
  else if (ext.match.pathSuffixes?.some((suffix) => path.endsWith(suffix))) score = 2;
  else if (ext.match.urlIncludes?.some((needle) => whole.includes(needle))) score = 1;
  return score;
}

export function matchExtensions(extensions: VideoExtension[], rawUrl: string): VideoExtension[] {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch (error) {
    ignoreCaughtError('match extensions', error, 'an unparseable URL is the invalid-input outcome');
    return [];
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return [];
  return extensions
    .map((ext) => ({ ext, score: matchScore(ext, url) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.ext.id.localeCompare(b.ext.id))
    .map((entry) => entry.ext);
}

export interface ResolvedPlaylistItem {
  title: string;
  url: string;
}

function playableUrl(raw: string, baseUrl: string): string | null {
  try {
    const url = new URL(raw.trim(), baseUrl);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch (error) {
    ignoreCaughtError(
      'resolve playable url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
}

function jsonItems(ext: VideoExtension, text: string, baseUrl: string): ResolvedPlaylistItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    ignoreCaughtError(
      'parse extension playlist json',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
  let list: unknown = parsed;
  const itemsPath = ext.playlist?.itemsPath;
  if (itemsPath) {
    for (const key of itemsPath.split('.').filter(Boolean)) {
      list =
        typeof list === 'object' && list !== null
          ? (list as Record<string, unknown>)[key]
          : undefined;
    }
  } else if (!Array.isArray(list) && typeof list === 'object' && list !== null) {
    const record = list as Record<string, unknown>;
    list = record.items ?? record.results ?? record.entries ?? [];
  }
  if (!Array.isArray(list)) return [];
  const urlField = ext.playlist?.urlField ?? 'url';
  const titleField = ext.playlist?.titleField ?? 'title';
  const out: ResolvedPlaylistItem[] = [];
  for (const entry of list.slice(0, 500)) {
    if (typeof entry === 'string') {
      const url = playableUrl(entry, baseUrl);
      if (url) out.push({ title: url, url });
      continue;
    }
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as Record<string, unknown>;
    const rawUrl = record[urlField] ?? record.href ?? record.src;
    if (typeof rawUrl !== 'string') continue;
    const url = playableUrl(rawUrl, baseUrl);
    if (!url) continue;
    const title = record[titleField] ?? record.name;
    out.push({ title: typeof title === 'string' && title ? title.slice(0, 300) : url, url });
  }
  return out;
}

export function resolvePlaylistWithExtension(
  ext: VideoExtension,
  text: string,
  baseUrl: string,
): ResolvedPlaylistItem[] {
  const format = ext.playlist?.format;
  if (!format) return [];
  if (format === 'rss' || format === 'atom') {
    return parsePodcastFeed(text)
      .episodes.map((episode) => {
        const url = playableUrl(episode.url, baseUrl);
        return url ? { title: episode.title, url } : null;
      })
      .filter((item): item is ResolvedPlaylistItem => item !== null)
      .slice(0, 500);
  }
  if (format === 'json') return jsonItems(ext, text, baseUrl);
  if (format === 'pls') {
    const out: ResolvedPlaylistItem[] = [];
    const files = new Map<string, string>();
    const titles = new Map<string, string>();
    for (const line of text.split(/\r?\n/)) {
      const file = /^File(\d+)=(.+)$/i.exec(line.trim());
      if (file) files.set(file[1] as string, (file[2] as string).trim());
      const title = /^Title(\d+)=(.+)$/i.exec(line.trim());
      if (title) titles.set(title[1] as string, (title[2] as string).trim());
    }
    for (const [index, raw] of [...files.entries()].sort((a, b) => Number(a[0]) - Number(b[0]))) {
      const url = playableUrl(raw, baseUrl);
      if (url) out.push({ title: titles.get(index) ?? url, url });
    }
    return out.slice(0, 500);
  }
  // m3u / m3u8: #EXTINF titles precede their stream URL.
  const out: ResolvedPlaylistItem[] = [];
  let pendingTitle: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#EXTINF')) {
      pendingTitle = trimmed.split(',').slice(1).join(',').trim() || null;
      continue;
    }
    if (trimmed.startsWith('#')) continue;
    const url = playableUrl(trimmed, baseUrl);
    if (url) out.push({ title: pendingTitle ?? url, url });
    pendingTitle = null;
    if (out.length >= 500) break;
  }
  return out;
}

export function buildMetadataRequest(
  ext: VideoExtension,
  input: { title: string; year?: number | null | undefined },
): string | null {
  if (!ext.metadata) return null;
  return ext.metadata.endpoint
    .replaceAll('{title}', encodeURIComponent(input.title))
    .replaceAll('{year}', input.year ? String(input.year) : '');
}

export function buildSourceUrl(ext: VideoExtension, query: string): string | null {
  if (!ext.source) return null;
  return ext.source.urlTemplate.replaceAll('{query}', encodeURIComponent(query));
}

/** Poster/subtitle candidate URLs found in a provider response body. */
export function extractMetadataCandidates(
  text: string,
  baseUrl: string,
): {
  posters: string[];
  subtitles: string[];
} {
  const found = text.match(/https?:\/\/[^\s"'<>\\)]+/g) ?? [];
  const posters = new Set<string>();
  const subtitles = new Set<string>();
  for (const raw of found) {
    const url = playableUrl(raw.replace(/[.,;]+$/, ''), baseUrl);
    if (!url) continue;
    const path = new URL(url).pathname.toLowerCase();
    if (/\.(jpg|jpeg|png|webp)$/.test(path)) posters.add(url);
    else if (/\.(srt|vtt|ass|ssa)$/.test(path)) subtitles.add(url);
  }
  return { posters: [...posters].slice(0, 20), subtitles: [...subtitles].slice(0, 20) };
}

// ------------------------------------------------------------- control ----

export interface VideoControlAction {
  id: string;
  label: string;
  commandId: string;
  mediaSessionAction: string | null;
  remote: boolean;
}

export const VIDEO_CONTROL_ACTIONS: VideoControlAction[] = [
  {
    id: 'play-pause',
    label: 'Play / pause',
    commandId: 'video.playPause',
    mediaSessionAction: 'play',
    remote: true,
  },
  { id: 'stop', label: 'Stop', commandId: 'video.stop', mediaSessionAction: 'stop', remote: true },
  {
    id: 'next',
    label: 'Next in queue',
    commandId: 'video.next',
    mediaSessionAction: 'nexttrack',
    remote: true,
  },
  {
    id: 'previous',
    label: 'Previous in queue',
    commandId: 'video.previous',
    mediaSessionAction: 'previoustrack',
    remote: true,
  },
  {
    id: 'seek-back',
    label: 'Seek back',
    commandId: 'video.seekBack',
    mediaSessionAction: 'seekbackward',
    remote: true,
  },
  {
    id: 'seek-forward',
    label: 'Seek forward',
    commandId: 'video.seekForward',
    mediaSessionAction: 'seekforward',
    remote: true,
  },
  {
    id: 'volume-up',
    label: 'Volume up',
    commandId: 'video.volumeUp',
    mediaSessionAction: null,
    remote: true,
  },
  {
    id: 'volume-down',
    label: 'Volume down',
    commandId: 'video.volumeDown',
    mediaSessionAction: null,
    remote: true,
  },
  {
    id: 'mute',
    label: 'Mute / unmute',
    commandId: 'video.mute',
    mediaSessionAction: null,
    remote: true,
  },
  {
    id: 'rate-up',
    label: 'Faster',
    commandId: 'video.rateUp',
    mediaSessionAction: null,
    remote: true,
  },
  {
    id: 'rate-down',
    label: 'Slower',
    commandId: 'video.rateDown',
    mediaSessionAction: null,
    remote: true,
  },
  {
    id: 'fullscreen',
    label: 'Fullscreen',
    commandId: 'video.fullscreen',
    mediaSessionAction: null,
    remote: false,
  },
  {
    id: 'snapshot',
    label: 'Snapshot frame',
    commandId: 'video.snapshot',
    mediaSessionAction: null,
    remote: false,
  },
  {
    id: 'loop',
    label: 'Cycle loop mode',
    commandId: 'video.loop',
    mediaSessionAction: null,
    remote: false,
  },
  {
    id: 'shuffle',
    label: 'Toggle shuffle',
    commandId: 'video.shuffle',
    mediaSessionAction: null,
    remote: false,
  },
];

export const CONTROL_STATUS = [
  {
    surface: 'HTTP control (VLC rc/http equivalent)',
    status:
      'Every video.* tRPC procedure is an MCP tool; agents and scripts get human-level control through the same permissions.',
  },
  {
    surface: 'OS media keys (D-Bus/MPRIS equivalent)',
    status:
      'Media Session API: metadata, artwork, playback/position state and play/pause/stop/seek/next/previous handlers where the browser exposes them.',
  },
  {
    surface: 'Global hotkeys when unfocused',
    status:
      'Needs the Tauri desktop shell; the web build states this plainly. In-app video.* commands are rebindable in Settings → Keybindings.',
  },
  {
    surface: 'Phone remote',
    status:
      'Pairing code + tokenised remote web UI served by the API; reachable where the API is (tailnet/LAN), transport commands only.',
  },
  {
    surface: 'Lua extensions',
    status:
      'Declarative manifests instead of arbitrary code: sources, playlist parsers, metadata fetchers and allowlisted filter presets, validated before they run.',
  },
] as const;

export function mediaSessionMetadata(input: {
  title: string;
  artist?: string | null | undefined;
  album?: string | null | undefined;
  artworkUrl?: string | null | undefined;
}): { title: string; artist: string; album: string; artwork: Array<{ src: string }> } {
  return {
    title: input.title.slice(0, 300) || 'Dockflow Video',
    artist: (input.artist ?? '').slice(0, 200),
    album: (input.album ?? 'Dockflow Video').slice(0, 200),
    artwork: input.artworkUrl ? [{ src: input.artworkUrl }] : [],
  };
}

export function mediaSessionPosition(input: {
  duration: number;
  position: number;
  rate: number;
}): { duration: number; playbackRate: number; position: number } | null {
  if (!Number.isFinite(input.duration) || input.duration <= 0) return null;
  const position = Number.isFinite(input.position)
    ? Math.min(Math.max(input.position, 0), input.duration)
    : 0;
  const playbackRate = Number.isFinite(input.rate) && input.rate > 0 ? input.rate : 1;
  return { duration: input.duration, playbackRate, position };
}

// -------------------------------------------------------------- remote ----

export const REMOTE_COMMANDS = [
  'play',
  'pause',
  'toggle',
  'stop',
  'seek-back',
  'seek-forward',
  'seek-to',
  'next',
  'previous',
  'volume',
  'mute',
  'rate',
] as const;
export type RemoteCommandKind = (typeof REMOTE_COMMANDS)[number];

export interface RemoteCommand {
  kind: RemoteCommandKind;
  value: number | null;
}

export function normalizeRemoteCommand(input: unknown): RemoteCommand | null {
  if (typeof input !== 'object' || input === null) return null;
  const raw = input as Record<string, unknown>;
  const kind = raw.kind as RemoteCommandKind;
  if (!REMOTE_COMMANDS.includes(kind)) return null;
  const numeric = typeof raw.value === 'number' && Number.isFinite(raw.value) ? raw.value : null;
  if (kind === 'seek-to') return numeric === null ? null : { kind, value: Math.max(0, numeric) };
  if (kind === 'volume')
    return numeric === null ? null : { kind, value: Math.min(1, Math.max(0, numeric)) };
  if (kind === 'rate')
    return numeric === null ? null : { kind, value: Math.min(4, Math.max(0.25, numeric)) };
  if (kind === 'seek-back' || kind === 'seek-forward')
    return { kind, value: numeric === null ? 10 : Math.min(600, Math.max(1, Math.abs(numeric))) };
  return { kind, value: null };
}

const REMOTE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const REMOTE_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;

export function isRemoteCode(value: unknown): value is string {
  return typeof value === 'string' && REMOTE_CODE_PATTERN.test(value);
}

export function remoteCodeFromBytes(bytes: Uint8Array): string {
  let code = '';
  for (let index = 0; index < 8; index++)
    code += REMOTE_CODE_ALPHABET[(bytes[index] ?? index) % REMOTE_CODE_ALPHABET.length];
  return code;
}

/** Omnibar verbs for the Video panel: "pause", "seek +30", "volume 50",
 * "rate 1.5", "next"… Returns the control action + optional value. */
export function parseVideoOmnibarCommand(
  raw: string,
): { actionId: string; value: number | null } | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;
  const seek = /^seek\s*([+-]?\d+(?:\.\d+)?)\s*s?$/.exec(text);
  if (seek) {
    const seconds = Number(seek[1]);
    return seconds < 0
      ? { actionId: 'seek-back', value: Math.abs(seconds) }
      : { actionId: 'seek-forward', value: seconds };
  }
  const volume = /^vol(?:ume)?\s+(\d{1,3})\s*%?$/.exec(text);
  if (volume) return { actionId: 'volume-set', value: Math.min(100, Number(volume[1])) / 100 };
  const rate = /^(?:rate|speed)\s+(\d+(?:\.\d+)?)\s*x?$/.exec(text);
  if (rate) return { actionId: 'rate-set', value: Math.min(4, Math.max(0.25, Number(rate[1]))) };
  const verbs: Record<string, string> = {
    play: 'play-pause',
    pause: 'play-pause',
    toggle: 'play-pause',
    stop: 'stop',
    next: 'next',
    previous: 'previous',
    prev: 'previous',
    mute: 'mute',
    unmute: 'mute',
    fullscreen: 'fullscreen',
    snapshot: 'snapshot',
    loop: 'loop',
    shuffle: 'shuffle',
    faster: 'rate-up',
    slower: 'rate-down',
    'volume up': 'volume-up',
    'volume down': 'volume-down',
  };
  const actionId = verbs[text];
  return actionId ? { actionId, value: null } : null;
}
