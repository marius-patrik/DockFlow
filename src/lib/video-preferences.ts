/**
 * Video slice 16 (parity §17 Preferences): the full VLC preference
 * areas as one typed catalogue. Every preference is a canonical
 * `video.*` settings key (settings.yaml "video" section, synced per
 * account localStorage + Postgres) and theme-managed, so a profile
 * ships its defaults as a `video.json` layer over the shared settings
 * system — no profile special cases. This module is the pure engine:
 * catalogue, normalisation (clamp/validate/drop unknown), diff vs
 * stock, per-area reset, versioned JSON import/export, advanced-tree
 * search, and the derived values other slices consume (cache policy,
 * language order, snapshot/recording filename patterns). Defaults
 * reproduce stock behaviour exactly.
 */

export const VIDEO_PREFERENCE_AREAS = [
  'interface',
  'audio',
  'video',
  'subtitles',
  'input',
  'stream-output',
  'playlist',
  'hotkeys',
] as const;
export type VideoPreferenceArea = (typeof VIDEO_PREFERENCE_AREAS)[number];

export const VIDEO_PREFERENCE_AREA_LABELS: Record<VideoPreferenceArea, string> = {
  interface: 'Interface',
  audio: 'Audio',
  video: 'Video',
  subtitles: 'Subtitles / OSD',
  input: 'Input / codecs',
  'stream-output': 'Stream output',
  playlist: 'Playlist',
  hotkeys: 'Hotkeys',
};

export type VideoPreferenceValue = boolean | number | string;

export interface VideoPreferenceDefinition {
  /** Canonical settings key, e.g. `video.volumeStep`. */
  key: string;
  area: VideoPreferenceArea;
  label: string;
  description: string;
  type: 'boolean' | 'number' | 'select' | 'text';
  default: VideoPreferenceValue;
  options?: Array<{ value: string; label: string }>;
  min?: number;
  max?: number;
  step?: number;
  /** Shown in the advanced tree (every knob is; simple view hides these). */
  advanced?: boolean;
}

const bool = (
  key: string,
  area: VideoPreferenceArea,
  label: string,
  description: string,
  def: boolean,
  advanced = false,
): VideoPreferenceDefinition => ({
  key: `video.${key}`,
  area,
  label,
  description,
  type: 'boolean',
  default: def,
  advanced,
});
const num = (
  key: string,
  area: VideoPreferenceArea,
  label: string,
  description: string,
  def: number,
  min: number,
  max: number,
  step = 1,
  advanced = false,
): VideoPreferenceDefinition => ({
  key: `video.${key}`,
  area,
  label,
  description,
  type: 'number',
  default: def,
  min,
  max,
  step,
  advanced,
});
const sel = (
  key: string,
  area: VideoPreferenceArea,
  label: string,
  description: string,
  def: string,
  options: Array<[string, string]>,
  advanced = false,
): VideoPreferenceDefinition => ({
  key: `video.${key}`,
  area,
  label,
  description,
  type: 'select',
  default: def,
  options: options.map(([value, label]) => ({ value, label })),
  advanced,
});
const text = (
  key: string,
  area: VideoPreferenceArea,
  label: string,
  description: string,
  def = '',
  advanced = false,
): VideoPreferenceDefinition => ({
  key: `video.${key}`,
  area,
  label,
  description,
  type: 'text',
  default: def,
  advanced,
});

export const VIDEO_PREFERENCES: VideoPreferenceDefinition[] = [
  // Interface
  bool(
    'osdEnabled',
    'interface',
    'On-screen display',
    'Show title/volume/rate/seek OSD over the video.',
    true,
  ),
  sel(
    'osdPosition',
    'interface',
    'OSD position',
    'Where OSD messages appear.',
    'bottom',
    [
      ['bottom', 'Bottom'],
      ['top', 'Top'],
      ['centre', 'Centre'],
    ],
    true,
  ),
  bool(
    'playlistInSidebar',
    'interface',
    'Playlist in sidebar',
    'Keep the queue/playlist section in the panel sidebar.',
    true,
  ),
  bool(
    'miniPlayerOnHide',
    'interface',
    'Mini-player when hidden',
    'Shrink to the mini-player instead of pausing when the panel is hidden.',
    false,
  ),
  bool(
    'backgroundPlayback',
    'interface',
    'Background playback',
    'Keep playing while the panel is not visible.',
    true,
  ),
  bool(
    'rememberRecent',
    'interface',
    'Remember recent media',
    'Keep the recent-media list (privacy: off forgets it).',
    true,
  ),
  bool(
    'rememberPosition',
    'interface',
    'Remember playback position',
    'Resume files where you left them (privacy).',
    true,
  ),
  bool(
    'networkMetadataFetch',
    'interface',
    'Network metadata fetching',
    'Opt-in: allow poster, subtitle-provider and CDDB-class lookups over the network. Off keeps metadata local/embedded only.',
    false,
  ),
  sel(
    'parentalRatingCap',
    'interface',
    'Parental rating cap',
    'Library items rated above this need the parental PIN (set in Video → Privacy). Off disables the lock.',
    'off',
    [
      ['off', 'Off'],
      ['g', 'G'],
      ['pg', 'PG'],
      ['pg13', 'PG-13'],
      ['r', 'R'],
    ],
  ),
  sel(
    'viewMode',
    'interface',
    'View mode',
    'Normal, minimal chrome, or fullscreen controller only.',
    'normal',
    [
      ['normal', 'Normal'],
      ['minimal', 'Minimal'],
      ['fullscreen-controller', 'Fullscreen controller'],
    ],
  ),
  text(
    'toolbarControls',
    'interface',
    'Toolbar controls',
    'Comma list of control ids in order; prefix - to hide (Interface section edits this).',
  ),
  text(
    'playlistColumns',
    'interface',
    'Playlist columns',
    'Comma list of column ids with optional :widthPx; prefix - to hide.',
  ),
  text(
    'dockedSections',
    'interface',
    'Docked sections',
    'Comma list of sidebar section ids; prefix - to hide.',
  ),
  bool(
    'statusReadout',
    'interface',
    'Status readout',
    'Show codec/bitrate/buffer/dropped-frames/rate line.',
    true,
  ),
  sel(
    'reducedMotion',
    'interface',
    'Reduced motion',
    'Reduce control/OSD animation; auto follows the system.',
    'auto',
    [
      ['auto', 'Auto (system)'],
      ['on', 'On'],
      ['off', 'Off'],
    ],
  ),
  bool(
    'highContrast',
    'interface',
    'High contrast controls',
    'Stronger control/OSD contrast.',
    false,
  ),
  bool(
    'colourBlindSafe',
    'interface',
    'Colour-blind safe status',
    'Status always carries icon + label, never colour only.',
    false,
  ),
  // Audio
  num(
    'volumeStep',
    'audio',
    'Volume step (%)',
    'How much one volume key/button press changes volume.',
    5,
    1,
    25,
  ),
  sel(
    'normalisationDefault',
    'audio',
    'Loudness normalisation default',
    'Normalisation applied to new sessions.',
    'off',
    [
      ['off', 'Off'],
      ['-23', 'Broadcast −23 LUFS'],
      ['-16', 'Podcast −16 LUFS'],
      ['-14', 'Streaming −14 LUFS'],
      ['-11', 'Loud −11 LUFS'],
    ],
  ),
  sel(
    'eqPresetDefault',
    'audio',
    'EQ preset default',
    'Equaliser preset for new sessions.',
    'flat',
    [
      ['flat', 'Flat'],
      ['bass', 'Bass boost'],
      ['treble', 'Treble boost'],
      ['vocal', 'Vocal'],
      ['night', 'Night'],
    ],
  ),
  sel(
    'resampleQuality',
    'audio',
    'Resampler quality',
    'Sample-rate conversion quality in the audio chain.',
    'high',
    [
      ['low', 'Low'],
      ['medium', 'Medium'],
      ['high', 'High (28-bit + dither)'],
    ],
    true,
  ),
  text(
    'audioLanguageOrder',
    'audio',
    'Audio language order',
    'Preferred audio languages, comma-separated (e.g. en, cs, sk).',
    'en',
  ),
  // Video
  bool(
    'fullscreenDefault',
    'video',
    'Fullscreen by default',
    'Open new media in fullscreen.',
    false,
  ),
  bool(
    'windowDecorations',
    'video',
    'Window decorations',
    'Show panel chrome around the video surface.',
    true,
    true,
  ),
  sel(
    'deinterlaceDefault',
    'video',
    'Deinterlace default',
    'Deinterlacing for new sessions.',
    'auto',
    [
      ['auto', 'Auto (cadence detection)'],
      ['off', 'Off'],
      ['bwdif', 'BWDIF'],
      ['yadif', 'YADIF'],
      ['w3fdif', 'W3FDIF'],
    ],
  ),
  sel('snapshotFormat', 'video', 'Snapshot format', 'Image format for frame snapshots.', 'jpeg', [
    ['jpeg', 'JPEG'],
    ['png', 'PNG'],
  ]),
  text(
    'snapshotDirectory',
    'video',
    'Snapshot directory',
    'Workspace folder snapshots save into. Empty = download.',
    '',
  ),
  text(
    'snapshotPattern',
    'video',
    'Snapshot filename pattern',
    'Tokens: {title} {time} {date} {seq}.',
    '{title}-{time}s',
    true,
  ),
  bool(
    'snapshotWithSubtitles',
    'video',
    'Snapshot includes subtitles',
    'Burn the active subtitle track into snapshots.',
    false,
  ),
  sel(
    'snapshotResolution',
    'video',
    'Snapshot resolution',
    'Original frame size or the displayed size.',
    'original',
    [
      ['original', 'Original resolution'],
      ['display', 'Display size'],
    ],
    true,
  ),
  // Subtitles / OSD
  bool(
    'subtitleAutoLoad',
    'subtitles',
    'Auto-load subtitles',
    'Select a subtitle track automatically on open.',
    true,
  ),
  text(
    'subtitleLanguageOrder',
    'subtitles',
    'Subtitle language order',
    'Preferred subtitle languages, comma-separated.',
    'en',
  ),
  sel(
    'subtitleEncoding',
    'subtitles',
    'Subtitle encoding',
    'Fallback text encoding for external subtitles.',
    'auto',
    [
      ['auto', 'Auto-detect'],
      ['utf-8', 'UTF-8'],
      ['windows-1250', 'Windows-1250 (Central Europe)'],
      ['windows-1252', 'Windows-1252 (Western)'],
      ['iso-8859-1', 'ISO-8859-1'],
      ['iso-8859-2', 'ISO-8859-2'],
    ],
    true,
  ),
  num(
    'subtitleFontSize',
    'subtitles',
    'Subtitle font size (%)',
    'Subtitle size relative to the video height.',
    100,
    50,
    300,
    5,
  ),
  num(
    'subtitlePosition',
    'subtitles',
    'Subtitle position (% from bottom)',
    'Vertical subtitle placement.',
    4,
    0,
    50,
  ),
  sel(
    'subtitleEffect',
    'subtitles',
    'Subtitle effect',
    'Text effect behind subtitles.',
    'outline',
    [
      ['none', 'None'],
      ['outline', 'Outline'],
      ['shadow', 'Shadow'],
      ['box', 'Background box'],
    ],
  ),
  // Input / codecs
  num(
    'cacheNetworkMs',
    'input',
    'Network cache (ms)',
    'Buffer for network streams.',
    1000,
    0,
    60000,
    100,
    true,
  ),
  num(
    'cacheFileMs',
    'input',
    'File cache (ms)',
    'Buffer for local files.',
    300,
    0,
    10000,
    50,
    true,
  ),
  text(
    'defaultDirectory',
    'input',
    'Default media directory',
    'Folder the open dialog starts in. Empty = workspace.',
    '',
  ),
  text(
    'networkProxy',
    'input',
    'Network proxy',
    'Proxy URL for stream fetching. Empty = direct.',
    '',
    true,
  ),
  sel(
    'maxHeightDefault',
    'input',
    'Maximum quality default',
    'Cap rendition height for new sessions.',
    'auto',
    [
      ['auto', 'Auto (source)'],
      ['2160', '2160p'],
      ['1440', '1440p'],
      ['1080', '1080p'],
      ['720', '720p'],
      ['480', '480p'],
    ],
  ),
  // Stream output
  sel(
    'streamMuxer',
    'stream-output',
    'Default stream muxer',
    'Container for stream output.',
    'hls',
    [
      ['hls', 'HLS'],
      ['mp4', 'MP4 (progressive)'],
      ['mkv', 'Matroska'],
      ['webm', 'WebM'],
    ],
    true,
  ),
  num(
    'streamTtl',
    'stream-output',
    'Multicast TTL',
    'Time-to-live for UDP/RTP multicast output.',
    1,
    1,
    255,
    1,
    true,
  ),
  bool(
    'sapAnnounce',
    'stream-output',
    'SAP announcements',
    'Announce stream outputs via SAP/SDP.',
    false,
    true,
  ),
  text(
    'recordingDirectory',
    'stream-output',
    'Recording directory',
    'Workspace folder recordings save into.',
    '',
  ),
  text(
    'recordingPattern',
    'stream-output',
    'Recording filename pattern',
    'Tokens: {title} {date} {time} {seq}.',
    '{title}-{date}-{time}',
    true,
  ),
  // Playlist
  sel('loopDefault', 'playlist', 'Loop default', 'Repeat mode for new queues.', 'off', [
    ['off', 'Off'],
    ['all', 'Repeat all'],
    ['one', 'Repeat one'],
  ]),
  bool('shuffleDefault', 'playlist', 'Shuffle by default', 'Shuffle new queues.', false),
  sel(
    'continuePlayback',
    'playlist',
    'Continue playback',
    'What happens when reopening media with a saved position.',
    'ask',
    [
      ['never', 'Start from beginning'],
      ['ask', 'Ask'],
      ['always', 'Always resume'],
    ],
  ),
  sel(
    'metadataFetch',
    'playlist',
    'Metadata fetch policy',
    'When artwork/metadata may be fetched from the network.',
    'auto',
    [
      ['auto', 'Automatic'],
      ['manual', 'Only on request'],
      ['never', 'Never'],
    ],
  ),
  bool(
    'skipWatchedDefault',
    'playlist',
    'Skip watched by default',
    'Skip finished items when advancing the queue.',
    false,
  ),
  // Hotkeys
  sel(
    'mouseWheel',
    'hotkeys',
    'Mouse wheel action',
    'What scrolling over the video does.',
    'seek',
    [
      ['seek', 'Seek'],
      ['volume', 'Volume'],
      ['none', 'Nothing'],
    ],
  ),
  num('wheelStepSec', 'hotkeys', 'Wheel seek step (s)', 'Seconds one wheel notch seeks.', 5, 1, 60),
  sel(
    'doubleClick',
    'hotkeys',
    'Double-click action',
    'What double-clicking the video does.',
    'fullscreen',
    [
      ['fullscreen', 'Toggle fullscreen'],
      ['play-pause', 'Play / pause'],
      ['none', 'Nothing'],
    ],
  ),
];

export const VIDEO_PREFERENCE_KEYS: string[] = VIDEO_PREFERENCES.map((entry) => entry.key);

export type VideoPreferenceValues = Record<string, VideoPreferenceValue>;

export function defaultVideoPreferences(): VideoPreferenceValues {
  return Object.fromEntries(VIDEO_PREFERENCES.map((entry) => [entry.key, entry.default]));
}

function normalizeValue(definition: VideoPreferenceDefinition, raw: unknown): VideoPreferenceValue {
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
