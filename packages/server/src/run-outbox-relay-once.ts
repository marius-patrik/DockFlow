import { claimableTopics } from './claimable-topics';
import { consumersForTopic } from './consumers-for-topic';
import { outboxBackoffMs } from './outbox-backoff-ms';
import { outboxErrorText } from './outbox-error-text';
import {
  DEFAULT_OUTBOX_RELAY_CONFIG,
  type OutboxConsumer,
  type OutboxRelayConfig,
  type OutboxRelayRunResult,
  type OutboxStore,
} from './outbox-relay';
import { validateOutboxConsumers } from './validate-outbox-consumers';
import { validateOutboxRelayConfig } from './validate-outbox-relay-config';

export async function runOutboxRelayOnce(
  store: OutboxStore,
  consumers: readonly OutboxConsumer[],
  options: { workerId: string; config?: OutboxRelayConfig; now?: Date },
): Promise<OutboxRelayRunResult> {
  const config = validateOutboxRelayConfig(options.config ?? DEFAULT_OUTBOX_RELAY_CONFIG);
  validateOutboxConsumers(consumers);
  if (!options.workerId.trim() || options.workerId !== options.workerId.trim()) {
    throw new Error('outbox relay: workerId must be a non-empty exact identity');
  }
  const result: OutboxRelayRunResult = {
    claimed: 0,
    delivered: 0,
    duplicatesSkipped: 0,
    retried: 0,
    deadLettered: 0,
    fenced: 0,
  };
  if (consumers.length === 0) return result;
  const now = options.now ?? new Date();
  const claimed = await store.claim({
    workerId: options.workerId,
    topics: claimableTopics(consumers),
    batchSize: config.batchSize,
    leaseMs: config.leaseMs,
    now,
  });
  result.claimed = claimed.length;
  for (const event of claimed) {
    try {
      for (const consumer of consumersForTopic(consumers, event.topic)) {
        const outcome = await store.deliver(consumer, event);
        if (outcome === 'duplicate') result.duplicatesSkipped += 1;
      }
    } catch (error) {
      const dead = event.attempts >= config.maxAttempts;
      const applied = await store.markFailed(event.id, options.workerId, {
        now,
        nextAttemptAt: dead
          ? null
          : new Date(now.getTime() + outboxBackoffMs(event.attempts, event.id, config)),
        error: outboxErrorText(error),
      });
      if (!applied) result.fenced += 1;
      else if (dead) result.deadLettered += 1;
      else result.retried += 1;
      continue;
    }
    const applied = await store.markDelivered(event.id, options.workerId, now);
    if (applied) result.delivered += 1;
    else result.fenced += 1;
  }
  return result;
}
