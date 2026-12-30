import { normalizePlayer } from './normalize-player';
import { MAX_PLAYERS, type SessionPlayer, type SessionSnapshot } from './video-session';
import { num } from './video-session-num';

export function normalizeSnapshot(raw: unknown): SessionSnapshot {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const players = Array.isArray(r.players)
    ? r.players
        .map((p, i) => normalizePlayer(p, i))
        .filter((p): p is SessionPlayer => p !== null)
        .slice(0, MAX_PLAYERS)
    : [];
  // Duplicate ids would merge independent sessions; suffix them apart.
  const seen = new Map<string, number>();
  for (const player of players) {
    const count = (seen.get(player.id) ?? 0) + 1;
    seen.set(player.id, count);
    if (count > 1) player.id = `${player.id}-${count}`;
  }
  return { version: 1, savedAt: num(r.savedAt, 0, 0, Number.MAX_SAFE_INTEGER), players };
}
