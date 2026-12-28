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

export type {
  VideoPreferenceArea,
  VideoPreferenceDefinition,
  VideoPreferenceValue,
  VideoPreferenceValues,
} from './video-preferences/part-01';
/** Split into declaration parts under ./video-preferences/ so no single file is a god-file. */
export {
  defaultVideoPreferences,
  VIDEO_PREFERENCE_AREA_LABELS,
  VIDEO_PREFERENCE_AREAS,
  VIDEO_PREFERENCE_KEYS,
  VIDEO_PREFERENCES,
} from './video-preferences/part-01';
export type {
  VideoPreferenceDiffEntry,
  VideoPreferencesExport,
  VideoPreferencesImportResult,
} from './video-preferences/part-02';
export {
  deriveVideoPreferenceEffects,
  diffVideoPreferences,
  expandFilenamePattern,
  exportVideoPreferences,
  groupVideoPreferences,
  importVideoPreferences,
  normalizeVideoPreferences,
  parseLanguageOrder,
  rankByLanguageOrder,
  resetVideoPreferences,
  searchVideoPreferences,
  videoPreferencesFromSettings,
} from './video-preferences/part-02';
