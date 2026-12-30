import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { parsePodcastFeed } from './parse-podcast-feed';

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
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;
export const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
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
export const FILTER_ARG = /^[A-Za-z0-9_.:=|+-]+$/;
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
export interface ResolvedPlaylistItem {
  title: string;
  url: string;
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
export const REMOTE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const REMOTE_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;
