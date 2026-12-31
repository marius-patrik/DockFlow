import type { OfflineQuality } from '@dockflow/lib/music/music-offline';

export type MusicQuality = OfflineQuality;

export type MusicDensity = 'comfortable' | 'compact';

export type ArtworkSize = 'small' | 'medium' | 'large';

export interface MusicSettings {
  streamQuality: MusicQuality;
  meteredStreamQuality: MusicQuality;
  downloadQuality: MusicQuality;
  normalise: boolean;
  crossfadeSec: number;
  gapless: boolean;
  automix: boolean;
  autoplaySimilar: boolean;
  explicitFilter: boolean;
  notifications: boolean;
  visualizerDefault: string;
  density: MusicDensity;
  artworkSize: ArtworkSize;
  artworkAccent: boolean;
  storageLimitMb: number;
  scanIntervalHours: number;
  autoTag: boolean;
  lyricsSources: string[];
  metadataSources: Array<(typeof METADATA_SOURCES)[number]>;
  sidebarSections: SectionCustomisation[];
  homeSections: SectionCustomisation[];
}

export const LYRICS_SOURCES = ['lrclib', 'embedded', 'genius'] as const;

export const METADATA_SOURCES = ['musicbrainz', 'deezer', 'itunes', 'discogs'] as const;

export const VISUALIZER_DEFAULTS = ['off', 'bars', 'wave', 'circles'] as const;

export const MUSIC_SIDEBAR_SECTIONS = [
  'now',
  'browse',
  'songs',
  'albums',
  'artists',
  'genres',
  'composers',
  'years',
  'favourites',
  'recent',
  'radio',
  'podcasts',
  'freeSources',
  'residency',
  'catalogue',
  'pages',
  'analysis',
  'automix',
  'creation',
  'playlistTools',
  'playlistPages',
  'mixes',
  'sources',
  'lyrics',
  'discover',
  'enrichment',
  'social',
  'devices',
  'automation',
  'accessibility',
  'performance',
  'privacy',
  'formats',
  'metadata',
  'health',
  'offline',
  'stats',
  'settings',
] as const;

export type MusicSidebarSection = (typeof MUSIC_SIDEBAR_SECTIONS)[number];

export const MUSIC_HOME_SECTIONS = [
  'recentlyPlayed',
  'favourites',
  'newReleases',
  'madeForYou',
  'topArtists',
  'playlists',
] as const;

export interface SectionCustomisation {
  id: string;
  visible: boolean;
}

export interface NetworkState {
  saveData?: boolean | undefined;
  effectiveType?: string | undefined;
  type?: string | undefined;
}

export interface CustomEqPreset {
  name: string;
  gains: number[];
}
export { crossfadeInFactor } from '@dockflow/lib/crossfade-in-factor';
export { crossfadeOutFactor } from '@dockflow/lib/crossfade-out-factor';
export { effectiveStreamQuality } from '@dockflow/lib/effective-stream-quality';
export { filterExplicit } from '@dockflow/lib/filter-explicit';
export { lyricsSourcePlan } from '@dockflow/lib/lyrics-source-plan';
export { musicStreamUrl } from '@dockflow/lib/music-stream-url';
export { normaliseSections } from '@dockflow/lib/normalise-sections';
export { orderHomeSections } from '@dockflow/lib/order-home-sections';
export { resolveMusicSettings } from '@dockflow/lib/resolve-music-settings';
export { visualizerModeForDefault } from '@dockflow/lib/visualizer-mode-for-default';
