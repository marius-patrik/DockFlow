import { PRESENCE_STALE_MS, type PresenceSession } from './collaboration';

/** Drops sessions whose heartbeat is older than the stale window. */
export function prunePresence(sessions: PresenceSession[], now: number): PresenceSession[] {
  return sessions.filter((s) => now - s.lastSeenAt <= PRESENCE_STALE_MS);
}
