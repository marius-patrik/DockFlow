import type { DaemonInfo, DaemonWatchdogVerdict } from './land-queue-state';

/**
 * Watchdog decision: respawn only a daemon that was running
 * here and is now dead or wedged (heartbeat older than the
 * stale bound, itself at least four heartbeat intervals). An
 * absent daemon is never first-started by the watchdog — that
 * stays the enqueue/ensure path — and a missing/unparseable
 * heartbeat on a live pid counts as wedged, since the daemon
 * rewrites it every interval.
 */
export function daemonWatchdog(
  info: DaemonInfo | null,
  nowMs = Date.now(),
  staleMs = 90_000,
): DaemonWatchdogVerdict {
  if (!info) return 'absent';
  if (!info.alive) return 'dead';
  const bound = Math.max(staleMs, 4 * (info.intervalMs ?? 0));
  const heartbeat = Date.parse(info.heartbeatAt ?? '');
  return Number.isFinite(heartbeat) && nowMs - heartbeat <= bound ? 'healthy' : 'stale-heartbeat';
}
