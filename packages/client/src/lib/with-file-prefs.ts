import {
  type FilePlaybackPrefs,
  MAX_PREF_ENTRIES,
  type PlaybackPrefsStore,
} from './video-playback';

/** Merge prefs for one file, evicting oldest entries past the cap. */
export function withFilePrefs(
  store: PlaybackPrefsStore,
  key: string,
  patch: FilePlaybackPrefs,
): PlaybackPrefsStore {
  const next: PlaybackPrefsStore = { ...store, [key]: { ...store[key], ...patch } };
  const keys = Object.keys(next);
  for (const stale of keys.slice(0, Math.max(0, keys.length - MAX_PREF_ENTRIES)))
    delete next[stale];
  return next;
}
