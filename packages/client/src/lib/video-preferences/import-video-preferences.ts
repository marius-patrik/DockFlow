import { defaultVideoPreferences } from './default-video-preferences';
import { normalizeVideoPreferences } from './normalize-video-preferences';
import { VIDEO_PREFERENCE_KEYS, VIDEO_PREFERENCES } from './video-preference-catalogue';
import type { VideoPreferencesImportResult } from './video-preference-types';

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
