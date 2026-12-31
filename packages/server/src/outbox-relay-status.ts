import { activeRelayState, type OutboxRelayStatus } from './outbox-relay';

/** Status of the relay running in this process, or null when none is. */
export function outboxRelayStatus(): OutboxRelayStatus | null {
  return activeRelayState.current?.status() ?? null;
}
