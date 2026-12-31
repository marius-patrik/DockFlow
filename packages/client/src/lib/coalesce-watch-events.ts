import type { WatchEvent } from './music-library-sources';
import { clampNumber } from './music-library-sources-clamp-number';

export function coalesceWatchEvents(
  events: readonly WatchEvent[],
  debounceMs = 1500,
  nowMs = Date.now(),
): { actions: WatchEvent[]; flushAtMs: number | null; ready: boolean; dropped: number } {
  const byPath = new Map<string, WatchEvent>();
  let dropped = 0;
  let lastAt = 0;
  for (const raw of events.slice(0, 50_000)) {
    const path = String(raw?.path ?? '').replace(/\\/g, '/');
    if (!path || !['add', 'change', 'remove', 'rename'].includes(raw.type)) {
      dropped += 1;
      continue;
    }
    const event: WatchEvent = {
      path,
      type: raw.type,
      atMs: clampNumber(raw.atMs, 0, Number.MAX_SAFE_INTEGER, nowMs),
      ...(raw.toPath ? { toPath: String(raw.toPath).replace(/\\/g, '/') } : {}),
    };
    lastAt = Math.max(lastAt, event.atMs);
    const prior = byPath.get(path);
    if (prior?.type === 'add' && event.type === 'remove') {
      byPath.delete(path);
      dropped += 2;
      continue;
    }
    if (prior && event.type === 'change' && prior.type === 'add') {
      byPath.set(path, { ...prior, atMs: event.atMs });
      dropped += 1;
      continue;
    }
    if (prior) dropped += 1;
    byPath.set(path, event);
  }
  const actions = [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
  const flushAtMs = actions.length ? lastAt + Math.max(0, debounceMs) : null;
  return { actions, flushAtMs, ready: flushAtMs != null && nowMs >= flushAtMs, dropped };
}
