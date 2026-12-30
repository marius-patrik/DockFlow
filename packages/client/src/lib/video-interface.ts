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

export const VIDEO_VIEW_MODES = ['normal', 'minimal', 'fullscreen-controller'] as const;

export type VideoViewMode = (typeof VIDEO_VIEW_MODES)[number];

export interface VideoColumnSpec {
  id: VideoPlaylistColumn;
  widthPx: number;
}

export const COLUMN_DEFAULT_WIDTHS: Record<VideoPlaylistColumn, number> = {
  title: 220,
  duration: 72,
  codec: 84,
  resolution: 96,
  size: 84,
  rating: 64,
  watched: 72,
  added: 96,
};

export interface VideoViewState {
  mode: VideoViewMode;
  showSidebar: boolean;
  showTransport: boolean;
  controllerOnly: boolean;
}

export interface VideoStatusInput {
  codec?: string | null | undefined;
  bitrateKbps?: number | null | undefined;
  bufferedSec?: number | null | undefined;
  droppedFrames?: number | null | undefined;
  rate?: number | null | undefined;
  buffering?: boolean | undefined;
}

export interface VideoAccessibility {
  reducedMotion: boolean;
  highContrast: boolean;
  colourBlindSafe: boolean;
  /** Class tokens the panel root carries; theme vars do the painting. */
  classes: string[];
}

export type VideoContextTarget = 'surface' | 'playlist-item' | 'library-item';

export interface VideoContextItem {
  id: string;
  label: string;
  group: 'primary' | 'playback' | 'library';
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
