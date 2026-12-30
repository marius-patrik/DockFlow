import { CAD_PRESENCE_TTL_MS, type CadPresenceEntry } from './collaboration';

export function pruneCadPresence(
  entries: CadPresenceEntry[],
  now = Date.now(),
): CadPresenceEntry[] {
  return entries
    .filter((e) => now - new Date(e.lastSeenAt).getTime() <= CAD_PRESENCE_TTL_MS)
    .sort((a, b) => a.userName.localeCompare(b.userName));
}
