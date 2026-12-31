import { CONFIG_ENV, type OutboxRelayConfig } from './outbox-relay';

export function validateOutboxRelayConfig(config: OutboxRelayConfig): OutboxRelayConfig {
  for (const key of Object.keys(CONFIG_ENV) as Array<keyof OutboxRelayConfig>) {
    const value = config[key];
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`outbox relay: ${key} must be a non-negative integer, got ${value}`);
    }
  }
  if (config.batchSize < 1) throw new Error('outbox relay: batchSize must be at least 1');
  if (config.leaseMs < 1) throw new Error('outbox relay: leaseMs must be at least 1');
  if (config.maxAttempts < 1) throw new Error('outbox relay: maxAttempts must be at least 1');
  if (config.maxBackoffMs < config.baseBackoffMs) {
    throw new Error('outbox relay: maxBackoffMs must be at least baseBackoffMs');
  }
  return config;
}
