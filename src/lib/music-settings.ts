/**
 * Pure settings & customisation logic for the Music panel (slice 20).
 *
 * The canonical store is the shell settings system: `music.*` fields in
 * settings.yaml, synced per account (localStorage + Postgres) and
 * editable in Settings → Music as well as the panel's Settings view.
 * This module resolves a raw settings-values record into typed,
 * clamped preferences and owns the list-shaped customisation that a
 * flat settings field cannot express well (custom EQ presets,
 * sidebar/home section order + visibility, source priorities,
 * scrobble service configs) as validated JSON-string settings.
 */
import { explicitBadge } from '@/lib/music-enrichment';
import { isOfflineQuality, type OfflineQuality } from '@/lib/music-offline';
import { clampEqGains, EQ_PRESETS } from '@/lib/music-playback';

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
  metadataSources: string[];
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

/** Ordered source priority: known sources only, deduped, missing appended. */
export function normaliseSourcePriority(value: unknown, known: readonly string[]): string[] {
  const wanted = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,\s]+/)
      : [];
  const out: string[] = [];
  for (const item of wanted) {
    const id = String(item).trim().toLowerCase();
    if (known.includes(id) && !out.includes(id)) out.push(id);
  }
  for (const id of known) if (!out.includes(id)) out.push(id);
  return out;
}

/**
 * Section order + visibility: unknown ids dropped, duplicates dropped,
 * sections the user has never seen appended visible (so a new panel
 * section appears instead of being silently hidden by an old setting).
 * `settings` can never be hidden — it is where hiding is undone.
 */
export function normaliseSections(
  value: unknown,
  known: readonly string[],
): SectionCustomisation[] {
  const raw = typeof value === 'string' ? safeParse(value) : value;
  const out: SectionCustomisation[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const id =
        typeof entry === 'string'
          ? entry
          : entry && typeof entry === 'object'
            ? String((entry as { id?: unknown | undefined }).id ?? '')
            : '';
      if (!known.includes(id) || out.some((s) => s.id === id)) continue;
      const visible =
        entry && typeof entry === 'object'
          ? (entry as { visible?: unknown }).visible !== false
          : true;
      out.push({ id, visible: id === 'settings' ? true : visible });
    }
  }
  for (const id of known) {
    if (!out.some((s) => s.id === id)) out.push({ id, visible: true });
  }
  return out;
}

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function moveSection(
  sections: readonly SectionCustomisation[],
  id: string,
  delta: -1 | 1,
): SectionCustomisation[] {
  const out = sections.map((s) => ({ ...s }));
  const index = out.findIndex((s) => s.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= out.length) return out;
  const [moved] = out.splice(index, 1);
  out.splice(target, 0, moved);
  return out;
}

export function toggleSection(
  sections: readonly SectionCustomisation[],
  id: string,
): SectionCustomisation[] {
  return sections.map((s) =>
    s.id === id && id !== 'settings' ? { ...s, visible: !s.visible } : { ...s },
  );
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

export interface NetworkState {
  saveData?: boolean | undefined;
  effectiveType?: string | undefined;
  type?: string | undefined;
}

/** Metered = save-data, cellular, or a slow effective connection type. */
export function isMeteredConnection(network: NetworkState | null | undefined): boolean {
  if (!network) return false;
  if (network.saveData) return true;
  if (network.type === 'cellular') return true;
  return network.effectiveType === 'slow-2g' || network.effectiveType === '2g';
}

export function effectiveStreamQuality(
  settings: MusicSettings,
  network: NetworkState | null | undefined,
): MusicQuality {
  return isMeteredConnection(network) ? settings.meteredStreamQuality : settings.streamQuality;
}

/** Stream URL for a server-resident track at the effective quality. */
export function musicStreamUrl(trackId: number, qualityTier: MusicQuality): string {
  return qualityTier === 'original'
    ? `/api/music/stream/${trackId}`
    : `/api/music/stream/${trackId}?quality=${qualityTier}`;
}

/** Explicit-content filter over title/album markers (enrichment badge). */
export function filterExplicit<
  T extends {
    title: string;
    album?: string | null | undefined;
    explicitness?: string | null | undefined;
  },
>(tracks: readonly T[], enabled: boolean): T[] {
  if (!enabled) return [...tracks];
  return tracks.filter(
    (track) =>
      track.explicitness !== 'explicit' &&
      explicitBadge(track.title, track.album ?? '') !== 'explicit',
  );
}

/** Storage cap check: 0 = unlimited. */
export function storageWithinLimit(usedBytes: number, limitMb: number): boolean {
  return limitMb <= 0 || usedBytes <= limitMb * 1024 * 1024;
}

/** Next scheduled library scan, or null when scheduling is off (0 h). */
export function nextScanAt(lastScanMs: number | null, intervalHours: number): number | null {
  if (intervalHours <= 0) return null;
  return (lastScanMs ?? 0) + intervalHours * 3_600_000;
}

// --- Custom EQ presets -----------------------------------------------------

export interface CustomEqPreset {
  name: string;
  gains: number[];
}

export function parseCustomEqPresets(value: unknown): CustomEqPreset[] {
  const raw = typeof value === 'string' ? safeParse(value) : value;
  if (!Array.isArray(raw)) return [];
  const out: CustomEqPreset[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const name = String((entry as { name?: unknown | undefined }).name ?? '')
      .trim()
      .slice(0, 60);
    const gains = (entry as { gains?: unknown }).gains;
    if (!name || !Array.isArray(gains)) continue;
    if (name.toLowerCase() in EQ_PRESETS) continue; // built-ins win
    if (out.some((p) => p.name.toLowerCase() === name.toLowerCase())) continue;
    out.push({ name, gains: clampEqGains(gains.map((g) => Number(g) || 0)) });
    if (out.length >= 32) break;
  }
  return out;
}

export function saveCustomEqPreset(
  presets: readonly CustomEqPreset[],
  name: string,
  gains: readonly number[],
): CustomEqPreset[] {
  const trimmed = name.trim().slice(0, 60);
  if (!trimmed || trimmed.toLowerCase() in EQ_PRESETS) return [...presets];
  const rest = presets.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase());
  return [...rest, { name: trimmed, gains: clampEqGains(gains) }].slice(-32);
}

export function deleteCustomEqPreset(
  presets: readonly CustomEqPreset[],
  name: string,
): CustomEqPreset[] {
  return presets.filter((p) => p.name.toLowerCase() !== name.trim().toLowerCase());
}

// --- Scrobble services -----------------------------------------------------

export interface ScrobbleService {
  id: 'lastfm' | 'listenbrainz' | 'librefm';
  username: string;
  /** Presence only — the token itself never round-trips through settings UI state. */
  hasToken: boolean;
  enabled: boolean;
}

export const SCROBBLE_SERVICES = ['lastfm', 'listenbrainz', 'librefm'] as const;

export function parseScrobbleServices(value: unknown): ScrobbleService[] {
  const raw = typeof value === 'string' ? safeParse(value) : value;
  const list = Array.isArray(raw) ? raw : [];
  return SCROBBLE_SERVICES.map((id) => {
    const entry = list.find(
      (item) =>
        item && typeof item === 'object' && (item as { id?: unknown | undefined }).id === id,
    ) as Record<string, unknown> | undefined;
    return {
      id,
      username: String(entry?.username ?? '')
        .trim()
        .slice(0, 80),
      hasToken: entry?.hasToken === true,
      enabled: entry?.enabled === true,
    };
  });
}

/** A service scrobbles only when enabled, named, and credentialed. */
export function activeScrobbleServices(services: readonly ScrobbleService[]): ScrobbleService[] {
  return services.filter((s) => s.enabled && s.username.length > 0 && s.hasToken);
}
