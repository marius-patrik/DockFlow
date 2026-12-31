import type { OutboxRelayConfig } from './outbox-relay';

/**
 * Retry delay after `attempt` (1-based, the attempt that just
 * failed): exponential from `baseBackoffMs`, capped at
 * `maxBackoffMs`, plus deterministic per-event jitter (up to +25%)
 * so a fleet of relays does not retry a poison batch in lockstep.
 */
export function outboxBackoffMs(
  attempt: number,
  eventId: number,
  config: Pick<OutboxRelayConfig, 'baseBackoffMs' | 'maxBackoffMs'>,
): number {
  const safeAttempt = Number.isFinite(attempt) ? Math.max(1, Math.trunc(attempt)) : 1;
  const safeEventId = Number.isFinite(eventId) ? Math.trunc(eventId) : 0;
  const exponent = Math.min(Math.max(safeAttempt - 1, 0), 30);
  const delay = Math.min(config.maxBackoffMs, config.baseBackoffMs * 2 ** exponent);
  const hash = Math.abs((safeEventId * 2_654_435_761 + safeAttempt * 40_503) % 1000) / 1000;
  return Math.round(delay + delay * 0.25 * hash);
}
