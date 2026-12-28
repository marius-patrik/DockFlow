/** Part 2 of 2 — split from ../video-preferences.ts; entry re-exports all parts. */
import type {
  VideoPreferenceArea,
  VideoPreferenceValue,
  VideoPreferenceDefinition,
  VideoPreferenceValues,
} from './part-01';
import {
  VIDEO_PREFERENCE_AREAS,
  VIDEO_PREFERENCE_AREA_LABELS,
  VIDEO_PREFERENCES,
  VIDEO_PREFERENCE_KEYS,
  defaultVideoPreferences,
} from './part-01';

export function normalizeValue(
  definition: VideoPreferenceDefinition,
  raw: unknown,
): VideoPreferenceValue {
  if (definition.type === 'boolean') return typeof raw === 'boolean' ? raw : definition.default;
  if (definition.type === 'number') {
    const value = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(value)) return definition.default;
    const clamped = Math.min(definition.max ?? value, Math.max(definition.min ?? value, value));
    const step = definition.step ?? 1;
    return Math.round(clamped / step) * step;
  }
  if (definition.type === 'select') {
    return definition.options?.some((option) => option.value === raw)
      ? (raw as string)
      : definition.default;
  }
  return typeof raw === 'string' ? raw.slice(0, 512) : definition.default;
}

/** Junk-tolerant: unknown keys dropped, values clamped/validated. */
export function normalizeVideoPreferences(raw: unknown): VideoPreferenceValues {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const values: VideoPreferenceValues = {};
  for (const definition of VIDEO_PREFERENCES) {
    // Accept both canonical `video.x` and bare `x` (import files).
    const candidate = source[definition.key] ?? source[definition.key.slice('video.'.length)];
    values[definition.key] = normalizeValue(definition, candidate);
  }
  return values;
}

/** Extract the video.* preferences from a full settings record. */
export function videoPreferencesFromSettings(
  settings: Record<string, unknown>,
): VideoPreferenceValues {
  return normalizeVideoPreferences(settings);
}

export interface VideoPreferenceDiffEntry {
  key: string;
  area: VideoPreferenceArea;
  label: string;
  value: VideoPreferenceValue;
  default: VideoPreferenceValue;
}

export function diffVideoPreferences(values: VideoPreferenceValues): VideoPreferenceDiffEntry[] {
  const normalized = normalizeVideoPreferences(values);
  return VIDEO_PREFERENCES.filter((entry) => normalized[entry.key] !== entry.default).map(
    (entry) => ({
      key: entry.key,
      area: entry.area,
      label: entry.label,
      value: normalized[entry.key] as VideoPreferenceValue,
      default: entry.default,
    }),
  );
}

/** Reset one area (or all) back to stock, keeping the rest. */
export function resetVideoPreferences(
  values: VideoPreferenceValues,
  area: VideoPreferenceArea | 'all',
): VideoPreferenceValues {
  const normalized = normalizeVideoPreferences(values);
  for (const entry of VIDEO_PREFERENCES) {
    if (area === 'all' || entry.area === area) normalized[entry.key] = entry.default;
  }
  return normalized;
}

export interface VideoPreferencesExport {
  kind: 'dockflow-video-preferences';
  version: 1;
  exportedAt: string;
  /** Only non-default values travel; import re-applies over stock. */
  values: VideoPreferenceValues;
}

export function exportVideoPreferences(
  values: VideoPreferenceValues,
  now: Date = new Date(),
): VideoPreferencesExport {
  const diff = diffVideoPreferences(values);
  return {
    kind: 'dockflow-video-preferences',
    version: 1,
    exportedAt: now.toISOString(),
    values: Object.fromEntries(diff.map((entry) => [entry.key, entry.value])),
  };
}

export interface VideoPreferencesImportResult {
  values: VideoPreferenceValues;
  applied: string[];
  rejected: string[];
}

/** Import an export envelope (or a bare values record) over stock. */
export function importVideoPreferences(raw: unknown): VideoPreferencesImportResult {
  const envelope =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const source =
    envelope && envelope.kind === 'dockflow-video-preferences' && envelope.values
      ? (envelope.values as Record<string, unknown>)
      : envelope;
  if (!source) return { values: defaultVideoPreferences(), applied: [], rejected: ['<root>'] };
  const known = new Set(VIDEO_PREFERENCE_KEYS);
  const bare = new Set(VIDEO_PREFERENCES.map((entry) => entry.key.slice('video.'.length)));
  const applied: string[] = [];
  const rejected: string[] = [];
  for (const key of Object.keys(source)) {
    if (known.has(key) || bare.has(key))
      applied.push(key.startsWith('video.') ? key : `video.${key}`);
    else rejected.push(key);
  }
  return { values: normalizeVideoPreferences(source), applied, rejected };
}

/** Advanced-tree search: every knob, diacritics-insensitive. */
export function searchVideoPreferences(query: string): VideoPreferenceDefinition[] {
  const fold = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const needle = fold(query.trim());
  if (!needle) return [...VIDEO_PREFERENCES];
  return VIDEO_PREFERENCES.filter((entry) =>
    fold(
      `${entry.key} ${entry.label} ${entry.description} ${VIDEO_PREFERENCE_AREA_LABELS[entry.area]}`,
    ).includes(needle),
  );
}

export function groupVideoPreferences(
  definitions: VideoPreferenceDefinition[] = VIDEO_PREFERENCES,
): Array<{ area: VideoPreferenceArea; label: string; entries: VideoPreferenceDefinition[] }> {
  return VIDEO_PREFERENCE_AREAS.map((area) => ({
    area,
    label: VIDEO_PREFERENCE_AREA_LABELS[area],
    entries: definitions.filter((entry) => entry.area === area),
  })).filter((group) => group.entries.length > 0);
}

/** "en, cs ,sk" → ['en','cs','sk'] (deduped, lowercased, capped). */
export function parseLanguageOrder(raw: string): string[] {
  const seen = new Set<string>();
  const order: string[] = [];
  for (const part of raw.split(/[,\s]+/)) {
    const code = part.trim().toLowerCase();
    if (code && /^[a-z]{2,3}(-[a-z0-9]+)?$/.test(code) && !seen.has(code)) {
      seen.add(code);
      order.push(code);
    }
  }
  return order.slice(0, 12);
}

/** Rank track languages by the preference order; unlisted keep order. */
export function rankByLanguageOrder<T extends { language: string | null }>(
  tracks: T[],
  order: string[],
): T[] {
  const rank = (track: T) => {
    const index = track.language ? order.indexOf(track.language.toLowerCase()) : -1;
    return index === -1 ? order.length : index;
  };
  return [...tracks].sort((a, b) => rank(a) - rank(b));
}

/** Expand {title} {date} {time} {seq}; result is a safe file stem. */
export function expandFilenamePattern(
  pattern: string,
  tokens: { title: string; positionSec?: number; sequence?: number; now?: Date },
): string {
  const now = tokens.now ?? new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const expanded = (pattern || '{title}')
    .replaceAll('{title}', tokens.title || 'video')
    .replaceAll('{date}', `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`)
    .replaceAll('{time}', String(Math.round(tokens.positionSec ?? 0)))
    .replaceAll('{seq}', String(tokens.sequence ?? 1).padStart(3, '0'));
  const safe = expanded
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  return (safe || 'video').slice(0, 180);
}

/** Derived values other slices consume, resolved once from preferences. */
export function deriveVideoPreferenceEffects(values: VideoPreferenceValues) {
  const prefs = normalizeVideoPreferences(values);
  const maxHeight = prefs['video.maxHeightDefault'];
  const normalisation = prefs['video.normalisationDefault'];
  return {
    osdEnabled: prefs['video.osdEnabled'] === true,
    volumeStepPercent: prefs['video.volumeStep'] as number,
    snapshotFormat: prefs['video.snapshotFormat'] as 'jpeg' | 'png',
    snapshotDirectory: prefs['video.snapshotDirectory'] as string,
    snapshotPattern: prefs['video.snapshotPattern'] as string,
    snapshotWithSubtitles: prefs['video.snapshotWithSubtitles'] === true,
    snapshotResolution: prefs['video.snapshotResolution'] as 'original' | 'display',
    recordingDirectory: prefs['video.recordingDirectory'] as string,
    recordingPattern: prefs['video.recordingPattern'] as string,
    cacheNetworkMs: prefs['video.cacheNetworkMs'] as number,
    cacheFileMs: prefs['video.cacheFileMs'] as number,
    maxHeight: maxHeight === 'auto' ? null : Number(maxHeight),
    normalisationTargetLufs: normalisation === 'off' ? null : Number(normalisation),
    audioLanguageOrder: parseLanguageOrder(prefs['video.audioLanguageOrder'] as string),
    subtitleLanguageOrder: parseLanguageOrder(prefs['video.subtitleLanguageOrder'] as string),
    loopDefault: prefs['video.loopDefault'] as 'off' | 'all' | 'one',
    shuffleDefault: prefs['video.shuffleDefault'] === true,
    doubleClick: prefs['video.doubleClick'] as 'fullscreen' | 'play-pause' | 'none',
    mouseWheel: prefs['video.mouseWheel'] as 'seek' | 'volume' | 'none',
    wheelStepSec: prefs['video.wheelStepSec'] as number,
    osdPosition: prefs['video.osdPosition'] as 'bottom' | 'top' | 'centre',
    rememberPosition: prefs['video.rememberPosition'] === true,
    fullscreenDefault: prefs['video.fullscreenDefault'] === true,
    windowDecorations: prefs['video.windowDecorations'] === true,
    deinterlaceDefault: prefs['video.deinterlaceDefault'] as string,
    resampleQuality: prefs['video.resampleQuality'] as 'low' | 'medium' | 'high',
    subtitleAutoLoad: prefs['video.subtitleAutoLoad'] === true,
    subtitleEncoding: prefs['video.subtitleEncoding'] as string,
    subtitleFontSizePercent: prefs['video.subtitleFontSize'] as number,
    subtitlePositionPercent: prefs['video.subtitlePosition'] as number,
    subtitleEffect: prefs['video.subtitleEffect'] as 'none' | 'outline' | 'shadow' | 'box',
    defaultDirectory: prefs['video.defaultDirectory'] as string,
    networkProxy: prefs['video.networkProxy'] as string,
    streamMuxer: prefs['video.streamMuxer'] as 'hls' | 'mp4' | 'mkv' | 'webm',
    streamTtl: prefs['video.streamTtl'] as number,
    sapAnnounce: prefs['video.sapAnnounce'] === true,
    continuePlayback: prefs['video.continuePlayback'] as 'never' | 'ask' | 'always',
    skipWatchedDefault: prefs['video.skipWatchedDefault'] === true,
    rememberRecent: prefs['video.rememberRecent'] === true,
    playlistInSidebar: prefs['video.playlistInSidebar'] === true,
    miniPlayerOnHide: prefs['video.miniPlayerOnHide'] === true,
    backgroundPlayback: prefs['video.backgroundPlayback'] === true,
    eqPresetDefault: prefs['video.eqPresetDefault'] as string,
    hotkeyProfile: prefs['video.hotkeyProfile'] as string,
    metadataFetch: prefs['video.metadataFetch'] as 'auto' | 'manual' | 'never',
    changedCount: diffVideoPreferences(prefs).length,
  };
}
