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

/** One function per file under ./video-preferences/; this entry re-exports the surface. */
export { defaultVideoPreferences } from './video-preferences/default-video-preferences';
export { deriveVideoPreferenceEffects } from './video-preferences/derive-video-preference-effects';
export { diffVideoPreferences } from './video-preferences/diff-video-preferences';
export { expandFilenamePattern } from './video-preferences/expand-filename-pattern';
export { exportVideoPreferences } from './video-preferences/export-video-preferences';
export { groupVideoPreferences } from './video-preferences/group-video-preferences';
export { importVideoPreferences } from './video-preferences/import-video-preferences';
export { normalizeVideoPreferences } from './video-preferences/normalize-video-preferences';
export { parseLanguageOrder } from './video-preferences/parse-language-order';
export { rankByLanguageOrder } from './video-preferences/rank-by-language-order';
export { resetVideoPreferences } from './video-preferences/reset-video-preferences';
export { searchVideoPreferences } from './video-preferences/search-video-preferences';
export type {
  VideoPreferenceArea,
  VideoPreferenceDefinition,
  VideoPreferenceValue,
  VideoPreferenceValues,
} from './video-preferences/video-preference-catalogue';
export {
  VIDEO_PREFERENCE_AREAS,
  VIDEO_PREFERENCES,
} from './video-preferences/video-preference-catalogue';
export { videoPreferencesFromSettings } from './video-preferences/video-preferences-from-settings';
