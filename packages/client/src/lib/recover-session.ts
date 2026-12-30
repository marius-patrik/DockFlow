import { normalizeSnapshot } from './normalize-snapshot';
import type { RecoveryPlan } from './video-session';

/** Crash/restart recovery: restore everything, but paused. */
export function recoverSession(raw: unknown, now: number, staleAfterSec = 7 * 24 * 3600) {
  const snapshot = normalizeSnapshot(raw);
  const ageSec = snapshot.savedAt > 0 ? Math.max(0, (now - snapshot.savedAt) / 1000) : 0;
  const wasPlaying = snapshot.players.filter((p) => p.playing).map((p) => p.id);
  const players = snapshot.players.map((p) => ({ ...p, playing: false }));
  const plan: RecoveryPlan = { players, ageSec, stale: ageSec > staleAfterSec, wasPlaying };
  return plan;
}
