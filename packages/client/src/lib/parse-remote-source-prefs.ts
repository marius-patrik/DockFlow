import { REMOTE_SOURCES, type RemoteSourceId } from './music-remote-sources';

/** Per-source enable/disable prefs; junk-tolerant, default all on. */
export function parseRemoteSourcePrefs(raw: string | null): Record<RemoteSourceId, boolean> {
  const prefs = Object.fromEntries(REMOTE_SOURCES.map((source) => [source.id, true])) as Record<
    RemoteSourceId,
    boolean
  >;
  if (!raw) return prefs;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const source of REMOTE_SOURCES) {
      if (typeof parsed[source.id] === 'boolean') prefs[source.id] = parsed[source.id] as boolean;
    }
  } catch {
    return prefs;
  }
  return prefs;
}
