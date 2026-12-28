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

/** Split into declaration parts under ./video-preferences/ so no single file is a god-file. */
export {
  VIDEO_PREFERENCE_AREAS,
  VIDEO_PREFERENCE_AREA_LABELS,
  VIDEO_PREFERENCES,
  VIDEO_PREFERENCE_KEYS,
  defaultVideoPreferences,
} from './video-preferences/part-01';
export type {
  VideoPreferenceArea,
  VideoPreferenceValue,
  VideoPreferenceDefinition,
  VideoPreferenceValues,
} from './video-preferences/part-01';
export {
  normalizeVideoPreferences,
  videoPreferencesFromSettings,
  diffVideoPreferences,
  resetVideoPreferences,
  exportVideoPreferences,
  importVideoPreferences,
  searchVideoPreferences,
  groupVideoPreferences,
  parseLanguageOrder,
  rankByLanguageOrder,
  expandFilenamePattern,
  deriveVideoPreferenceEffects,
} from './video-preferences/part-02';
export type {
  VideoPreferenceDiffEntry,
  VideoPreferencesExport,
  VideoPreferencesImportResult,
} from './video-preferences/part-02';
