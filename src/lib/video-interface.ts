/**
 * Video slice 23 (parity §26 Interface & Customisation): pure engine.
 * Toolbar control order/visibility, playlist columns + widths, dockable
 * sidebar sections, view modes, status readout, accessibility
 * resolution and target-aware context-menu items. Every knob is a
 * general `video.*` settings key (theme-managed; profile video.json
 * layers ship defaults as data) — no profile special cases, defaults
 * reproduce stock behaviour.
 */

export const VIDEO_TOOLBAR_CONTROLS = [
  'play',
  'stop',
  'previous',
  'next',
  'seek-back',
  'seek-forward',
  'volume',
  'mute',
  'rate',
  'subtitles',
  'audio',
  'quality',
  'snapshot',
  'cast',
  'pip',
  'fullscreen',
  'loop',
  'shuffle',
  'bookmark',
] as const;
export type VideoToolbarControl = (typeof VIDEO_TOOLBAR_CONTROLS)[number];

export const VIDEO_PLAYLIST_COLUMNS = [
  'title',
  'duration',
  'codec',
  'resolution',
  'size',
  'rating',
  'watched',
  'added',
] as const;
export type VideoPlaylistColumn = (typeof VIDEO_PLAYLIST_COLUMNS)[number];

export const VIDEO_DOCKED_SECTIONS = [
  'open',
  'playlist',
  'library',
  'display',
  'audio',
  'subtitles',
  'snapshot',
  'metadata',
  'network',
  'convert',
  'disc',
  'cast',
  'extensions',
  'preferences',
  'interface',
] as const;
export type VideoDockedSection = (typeof VIDEO_DOCKED_SECTIONS)[number];

export const VIDEO_VIEW_MODES = ['normal', 'minimal', 'fullscreen-controller'] as const;
export type VideoViewMode = (typeof VIDEO_VIEW_MODES)[number];

/** Parse a comma list spec: `a,b,-c` → ordered visible + hidden sets.
 * Unknown/duplicate ids drop; ids absent from the spec append visible
 * in catalogue order (so new controls appear without a migration). */
export function parseIdList<T extends string>(
  spec: unknown,
  catalogue: readonly T[],
): { visible: T[]; hidden: T[] } {
  const visible: T[] = [];
  const hidden: T[] = [];
  const seen = new Set<string>();
  if (typeof spec === 'string') {
    for (const raw of spec.split(',')) {
      const token = raw.trim();
      if (!token) continue;
      const hide = token.startsWith('-');
      const id = (hide ? token.slice(1) : token).split(':')[0]?.trim() ?? '';
      if (!catalogue.includes(id as T) || seen.has(id)) continue;
      seen.add(id);
      (hide ? hidden : visible).push(id as T);
    }
  }
  for (const id of catalogue) if (!seen.has(id)) visible.push(id);
  return { visible, hidden };
}

export function serialiseIdList<T extends string>(visible: T[], hidden: T[]): string {
  return [...visible, ...hidden.map((id) => `-${id}`)].join(',');
}

export function moveId<T extends string>(list: T[], id: T, delta: -1 | 1): T[] {
  const index = list.indexOf(id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  [next[index], next[target]] = [next[target] as T, next[index] as T];
  return next;
}

export function toggleId<T extends string>(
  state: { visible: T[]; hidden: T[] },
  id: T,
): { visible: T[]; hidden: T[] } {
  if (state.visible.includes(id)) {
    // Never hide the last visible entry: an empty toolbar/column set
    // would strand the user with no way back in-panel.
    if (state.visible.length <= 1) return state;
    return {
      visible: state.visible.filter((entry) => entry !== id),
      hidden: [...state.hidden, id],
    };
  }
  return {
    visible: [...state.visible, id],
    hidden: state.hidden.filter((entry) => entry !== id),
  };
}

export interface VideoColumnSpec {
  id: VideoPlaylistColumn;
  widthPx: number;
}

const COLUMN_DEFAULT_WIDTHS: Record<VideoPlaylistColumn, number> = {
  title: 220,
  duration: 72,
  codec: 84,
  resolution: 96,
  size: 84,
  rating: 64,
  watched: 72,
  added: 96,
};

export function parsePlaylistColumns(spec: unknown): {
  columns: VideoColumnSpec[];
  hidden: VideoPlaylistColumn[];
} {
  const widths = new Map<string, number>();
  if (typeof spec === 'string') {
    for (const raw of spec.split(',')) {
      const [idPart, widthPart] = raw.trim().split(':');
      const width = Number(widthPart);
      if (idPart && Number.isFinite(width) && width > 0)
        widths.set(idPart.replace(/^-/, ''), Math.min(480, Math.max(48, Math.round(width))));
    }
  }
  const { visible, hidden } = parseIdList(spec, VIDEO_PLAYLIST_COLUMNS);
  return {
    columns: visible.map((id) => ({ id, widthPx: widths.get(id) ?? COLUMN_DEFAULT_WIDTHS[id] })),
    hidden,
  };
}

export function serialisePlaylistColumns(
  columns: VideoColumnSpec[],
  hidden: VideoPlaylistColumn[],
): string {
  return [
    ...columns.map((column) =>
      column.widthPx === COLUMN_DEFAULT_WIDTHS[column.id]
        ? column.id
        : `${column.id}:${column.widthPx}`,
    ),
    ...hidden.map((id) => `-${id}`),
  ].join(',');
}

export interface VideoViewState {
  mode: VideoViewMode;
  showSidebar: boolean;
  showTransport: boolean;
  controllerOnly: boolean;
}

export function resolveViewMode(mode: unknown, fullscreen: boolean): VideoViewState {
  const resolved: VideoViewMode = VIDEO_VIEW_MODES.includes(mode as VideoViewMode)
    ? (mode as VideoViewMode)
    : 'normal';
  if (resolved === 'minimal')
    return { mode: resolved, showSidebar: false, showTransport: false, controllerOnly: false };
  if (resolved === 'fullscreen-controller' && fullscreen)
    return { mode: resolved, showSidebar: false, showTransport: true, controllerOnly: true };
  return { mode: resolved, showSidebar: true, showTransport: true, controllerOnly: false };
}

export interface VideoStatusInput {
  codec?: string | null;
  bitrateKbps?: number | null;
  bufferedSec?: number | null;
  droppedFrames?: number | null;
  rate?: number | null;
  buffering?: boolean;
}

/** Status contributions line; locale-formatted numbers, empty parts
 * omitted, buffering stated in words (never colour-only). */
export function formatVideoStatus(input: VideoStatusInput, locale = 'en'): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const parts: string[] = [];
  if (input.buffering) parts.push('Buffering…');
  if (input.codec) parts.push(input.codec.toUpperCase());
  if (input.bitrateKbps && input.bitrateKbps > 0)
    parts.push(
      input.bitrateKbps >= 1000
        ? `${number.format(input.bitrateKbps / 1000)} Mb/s`
        : `${number.format(input.bitrateKbps)} kb/s`,
    );
  if (input.bufferedSec != null && input.bufferedSec >= 0)
    parts.push(`${number.format(input.bufferedSec)}s buffered`);
  if (input.droppedFrames != null && input.droppedFrames > 0)
    parts.push(`${number.format(input.droppedFrames)} dropped`);
  if (input.rate != null && input.rate !== 1) parts.push(`${number.format(input.rate)}×`);
  return parts.join(' · ');
}

export interface VideoAccessibility {
  reducedMotion: boolean;
  highContrast: boolean;
  colourBlindSafe: boolean;
  /** Class tokens the panel root carries; theme vars do the painting. */
  classes: string[];
}

export function resolveAccessibility(
  prefs: { reducedMotion?: unknown; highContrast?: unknown; colourBlindSafe?: unknown },
  mediaReducedMotion: boolean,
): VideoAccessibility {
  const reducedMotion =
    prefs.reducedMotion === 'on' || (prefs.reducedMotion !== 'off' && mediaReducedMotion);
  const highContrast = prefs.highContrast === true;
  const colourBlindSafe = prefs.colourBlindSafe === true;
  const classes: string[] = [];
  if (reducedMotion) classes.push('video-reduced-motion');
  if (highContrast) classes.push('video-high-contrast');
  if (colourBlindSafe) classes.push('video-colour-blind-safe');
  return { reducedMotion, highContrast, colourBlindSafe, classes };
}

/** Status indicator descriptor: icon + label always, colour is an
 * accent only — colour-blind safe by construction. */
export function statusIndicator(state: 'playing' | 'paused' | 'buffering' | 'error' | 'ended'): {
  icon: string;
  label: string;
} {
  switch (state) {
    case 'playing':
      return { icon: 'play', label: 'Playing' };
    case 'paused':
      return { icon: 'pause', label: 'Paused' };
    case 'buffering':
      return { icon: 'loader', label: 'Buffering' };
    case 'error':
      return { icon: 'alert', label: 'Error' };
    case 'ended':
      return { icon: 'check', label: 'Ended' };
  }
}

export type VideoContextTarget = 'surface' | 'playlist-item' | 'library-item';

export interface VideoContextItem {
  id: string;
  label: string;
  group: 'primary' | 'playback' | 'library';
}

/** Target-aware context menu items (ids map to panel commands; the
 * shell context-menu customisation layer filters/renames/reorders). */
export function videoContextItems(
  target: VideoContextTarget,
  state: { playing?: boolean; hasMedia?: boolean } = {},
): VideoContextItem[] {
  if (target === 'surface') {
    if (!state.hasMedia)
      return [
        { id: 'video.openFile', label: 'Open file…', group: 'primary' },
        { id: 'video.openUrl', label: 'Open URL…', group: 'primary' },
      ];
    return [
      {
        id: 'video.togglePlay',
        label: state.playing ? 'Pause' : 'Play',
        group: 'primary',
      },
      { id: 'video.stop', label: 'Stop', group: 'playback' },
      { id: 'video.snapshot', label: 'Take snapshot', group: 'playback' },
      { id: 'video.bookmark', label: 'Add bookmark', group: 'playback' },
      { id: 'video.fullscreen', label: 'Fullscreen', group: 'playback' },
      { id: 'video.pip', label: 'Picture in picture', group: 'playback' },
    ];
  }
  if (target === 'playlist-item')
    return [
      { id: 'video.queuePlay', label: 'Play now', group: 'primary' },
      { id: 'video.queueNext', label: 'Play next', group: 'playback' },
      { id: 'video.queueRemove', label: 'Remove from queue', group: 'library' },
      { id: 'video.queueClearWatched', label: 'Clear watched', group: 'library' },
    ];
  return [
    { id: 'video.libraryPlay', label: 'Play', group: 'primary' },
    { id: 'video.libraryEnqueue', label: 'Add to queue', group: 'playback' },
    { id: 'video.libraryFavourite', label: 'Toggle favourite', group: 'library' },
    { id: 'video.libraryMarkWatched', label: 'Mark watched', group: 'library' },
  ];
}

export interface VideoInterfaceSettings {
  viewMode: VideoViewMode;
  toolbarControls: string;
  playlistColumns: string;
  dockedSections: string;
  statusReadout: boolean;
  reducedMotion: 'auto' | 'on' | 'off';
  highContrast: boolean;
  colourBlindSafe: boolean;
}

export function interfaceSettingsFromValues(
  values: Record<string, unknown>,
): VideoInterfaceSettings {
  const text = (key: string) => (typeof values[key] === 'string' ? (values[key] as string) : '');
  return {
    viewMode: VIDEO_VIEW_MODES.includes(values['video.viewMode'] as VideoViewMode)
      ? (values['video.viewMode'] as VideoViewMode)
      : 'normal',
    toolbarControls: text('video.toolbarControls'),
    playlistColumns: text('video.playlistColumns'),
    dockedSections: text('video.dockedSections'),
    statusReadout: values['video.statusReadout'] !== false,
    reducedMotion:
      values['video.reducedMotion'] === 'on' || values['video.reducedMotion'] === 'off'
        ? (values['video.reducedMotion'] as 'on' | 'off')
        : 'auto',
    highContrast: values['video.highContrast'] === true,
    colourBlindSafe: values['video.colourBlindSafe'] === true,
  };
}

export function resolveVideoInterface(
  values: Record<string, unknown>,
  runtime: { fullscreen?: boolean; mediaReducedMotion?: boolean; locale?: string } = {},
  status: VideoStatusInput = {},
) {
  const settings = interfaceSettingsFromValues(values);
  return {
    settings,
    view: resolveViewMode(settings.viewMode, runtime.fullscreen === true),
    toolbar: parseIdList(settings.toolbarControls, VIDEO_TOOLBAR_CONTROLS),
    columns: parsePlaylistColumns(settings.playlistColumns),
    sections: parseIdList(settings.dockedSections, VIDEO_DOCKED_SECTIONS),
    accessibility: resolveAccessibility(settings, runtime.mediaReducedMotion === true),
    statusLine: settings.statusReadout ? formatVideoStatus(status, runtime.locale ?? 'en') : '',
  };
}
