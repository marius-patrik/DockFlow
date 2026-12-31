import { CONFIG_ENV, DEFAULT_OUTBOX_RELAY_CONFIG, type OutboxRelayConfig } from './outbox-relay';
import { validateOutboxRelayConfig } from './validate-outbox-relay-config';

/**
 * Env config, or null when the relay is disabled on this instance
 * (`DOCKFLOW_OUTBOX_POLL_MS=0`). Invalid values throw — a relay that
 * cannot run as configured must say so, not guess.
 */
export function resolveOutboxRelayConfig(
  env: Record<string, string | undefined>,
): OutboxRelayConfig | null {
  const config = { ...DEFAULT_OUTBOX_RELAY_CONFIG };
  for (const key of Object.keys(CONFIG_ENV) as Array<keyof OutboxRelayConfig>) {
    const raw = env[CONFIG_ENV[key]]?.trim();
    if (raw === undefined || raw === '') continue;
    const value = Number(raw);
    if (!Number.isSafeInteger(value)) {
      throw new Error(`outbox relay: ${CONFIG_ENV[key]} must be an integer, got ${raw}`);
    }
    config[key] = value;
  }
  validateOutboxRelayConfig(config);
  return config.pollMs === 0 ? null : config;
}
