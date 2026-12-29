import type { OutboxConsumer } from './outbox-relay';
import { settingsCache, settingsCacheKey } from './settings-cache';

/**
 * Built-in outbox consumers (DB slice 3, issue #296). Each consumer
 * is idempotent and order-tolerant, as the relay's at-least-once
 * delivery requires. Topics without a consumer here stay pending in
 * `outbox_events` — visible, not dropped — until their owning slice
 * registers one (search projection, realtime fan-out, blob
 * scan/thumbnail): `blob.uploaded`, `mcp.write`, `mcp.token.changed`.
 */

function payloadString(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key];
  return typeof value === 'string' && value.trim() ? value : null;
}

/**
 * Account/workspace changes drop the affected settings cache entries
 * on every instance the relay runs on, instead of waiting out the
 * TTL. Pure cache deletion: replaying the event is a no-op.
 */
export const settingsCacheInvalidationConsumer: OutboxConsumer = {
  name: 'settings-cache-invalidate',
  topics: ['account.role.changed', 'account.host-access.changed', 'workspace.member.changed'],
  handle: async (event) => {
    const payload = (event.payload ?? {}) as Record<string, unknown>;
    const workspaceId = payloadString(payload, 'workspaceId') ?? event.workspaceId;
    const userIds = new Set(
      [payloadString(payload, 'userId'), event.userId].filter(
        (value): value is string => value !== null,
      ),
    );
    for (const userId of userIds) {
      settingsCache.invalidate(settingsCacheKey(userId));
      if (workspaceId) settingsCache.invalidate(settingsCacheKey(userId, workspaceId));
    }
    if (workspaceId) settingsCache.invalidatePrefix(`settings:v1:ws:${workspaceId}:`);
  },
};

export const builtInOutboxConsumers: readonly OutboxConsumer[] = [
  settingsCacheInvalidationConsumer,
];
