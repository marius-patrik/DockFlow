/**
 * Exponential reconnect delay for the /api/watch socket: 2s, 4s, 8s,
 * 16s, then capped at 30s. A proxy 502 (handshake refused) or an
 * open-then-drop flap keeps incrementing attempts, so a down server
 * is retried at most twice a minute instead of hammered every second.
 * Junk-tolerant: non-finite / negative attempts clamp to the first step.
 */
export function watchReconnectDelay(attempts: number): number {
  const step = Number.isFinite(attempts) ? Math.max(1, Math.floor(attempts)) : 1;
  return Math.min(30_000, 1_000 * 2 ** Math.min(step, 5));
}
