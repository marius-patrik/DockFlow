import { isOfflineQuality } from '@dockflow/lib/is-offline-quality';
import {
  LYRICS_SOURCES,
  METADATA_SOURCES,
  MUSIC_HOME_SECTIONS,
  MUSIC_SIDEBAR_SECTIONS,
  type MusicQuality,
  type MusicSettings,
  VISUALIZER_DEFAULTS,
} from '@dockflow/lib/music/music-settings';
import { normaliseSections } from '@dockflow/lib/normalise-sections';
import { normaliseSourcePriority } from '@dockflow/lib/normalise-source-priority';

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function quality(value: unknown, fallback: MusicQuality): MusicQuality {
  return isOfflineQuality(value) ? value : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Resolve typed Music preferences from a raw settings-values record. */
export function resolveMusicSettings(values: Record<string, unknown>): MusicSettings {
  const density = values['music.density'];
  const artworkSize = values['music.artworkSize'];
  const visualizer = values['music.visualizerDefault'];
  return {
    streamQuality: quality(values['music.streamQuality'], 'original'),
    meteredStreamQuality: quality(values['music.meteredStreamQuality'], 'normal'),
    downloadQuality: quality(values['music.downloadQuality'], 'normal'),
    normalise: bool(values['music.normalise'], true),
    crossfadeSec: clamp(values['music.crossfadeSec'], 0, 12, 0),
    gapless: bool(values['music.gapless'], true),
    automix: bool(values['music.automix'], false),
    autoplaySimilar: bool(values['music.autoplaySimilar'], false),
    explicitFilter: bool(values['music.explicitFilter'], false),
    notifications: bool(values['music.notifications'], false),
    visualizerDefault:
      typeof visualizer === 'string' &&
      (VISUALIZER_DEFAULTS as readonly string[]).includes(visualizer)
        ? visualizer
        : 'bars',
    density: density === 'compact' ? 'compact' : 'comfortable',
    artworkSize: artworkSize === 'small' || artworkSize === 'large' ? artworkSize : 'medium',
    artworkAccent: bool(values['music.artworkAccent'], true),
    storageLimitMb: clamp(values['music.storageLimitMb'], 0, 1_000_000, 0),
    scanIntervalHours: clamp(values['music.scanIntervalHours'], 0, 168, 24),
    autoTag: bool(values['music.autoTag'], true),
    lyricsSources: normaliseSourcePriority(values['music.lyricsSources'], LYRICS_SOURCES),
    metadataSources: normaliseSourcePriority(values['music.metadataSources'], METADATA_SOURCES),
    sidebarSections: normaliseSections(values['music.sidebarSections'], MUSIC_SIDEBAR_SECTIONS),
    homeSections: normaliseSections(values['music.homeSections'], MUSIC_HOME_SECTIONS),
  };
}
