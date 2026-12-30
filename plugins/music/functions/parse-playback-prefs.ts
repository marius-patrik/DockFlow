import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { clampDelayMs } from './clamp-delay-ms';
import { clampRate } from './clamp-rate';
import type { FilePlaybackPrefs, PlaybackPrefsStore } from './video-playback';

export function parsePlaybackPrefs(raw: string | null): PlaybackPrefsStore {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const store: PlaybackPrefsStore = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const prefs = value as FilePlaybackPrefs;
      store[key] = {
        ...(typeof prefs.rate === 'number' ? { rate: clampRate(prefs.rate) } : {}),
        ...(typeof prefs.volume === 'number'
          ? { volume: Math.min(1, Math.max(0, prefs.volume)) }
          : {}),
        ...(typeof prefs.muted === 'boolean' ? { muted: prefs.muted } : {}),
        ...(typeof prefs.audioDelayMs === 'number'
          ? { audioDelayMs: clampDelayMs(prefs.audioDelayMs) }
          : {}),
        ...(typeof prefs.subtitleDelayMs === 'number'
          ? { subtitleDelayMs: clampDelayMs(prefs.subtitleDelayMs) }
          : {}),
        ...(typeof prefs.subtitleFpsFrom === 'number'
          ? { subtitleFpsFrom: prefs.subtitleFpsFrom }
          : {}),
        ...(typeof prefs.subtitleFpsTo === 'number' ? { subtitleFpsTo: prefs.subtitleFpsTo } : {}),
      };
    }
    return store;
  } catch (error) {
    ignoreCaughtError(
      'parse playback prefs',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return {};
  }
}
