import type { OutboxConsumer } from './outbox-relay';
import { deleteSearchChunks, replaceSearchChunks } from './search-projection';
import { settingsCache, settingsCacheKey } from './settings-cache';

/**
 * Built-in outbox consumers (DB slice 3, issue #296). Each consumer
 * is idempotent and order-tolerant, as the relay's at-least-once
 * delivery requires. Topics without a consumer here stay pending in
 * `outbox_events` — visible, not dropped — until their owning slice
 * registers one (realtime fan-out, blob scan/thumbnail):
 * `blob.uploaded`, `mcp.write`, `mcp.token.changed`. Search
 * projection rebuilds are consumed below (`search.reindex` /
 * `search.remove`).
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

/**
 * Search projection rebuilds (DB slice 7, issue #299): a business write
 * enqueues `search.reindex` (full title/body payload) or `search.remove`
 * in its own transaction; this consumer applies it idempotently in the
 * relay transaction, so redelivery re-projects the same chunks and a
 * trashed/purged entity's chunks clear with the event. Malformed
 * payloads throw — the relay retries and dead-letters visibly instead
 * of silently dropping an index update.
 */
export const searchProjectionConsumer: OutboxConsumer = {
  name: 'search-projection',
  topics: ['search.reindex', 'search.remove'],
  handle: async (event, tx) => {
    const payload = (event.payload ?? {}) as Record<string, unknown>;
    const userId = payloadString(payload, 'userId') ?? event.userId;
    const entityType = payloadString(payload, 'entityType');
    const entityId = payloadString(payload, 'entityId');
    if (!userId || !entityType || !entityId) {
      throw new Error(
        `search projection event ${event.id}: userId, entityType and entityId are required`,
      );
    }
    if (event.topic === 'search.remove') {
      await deleteSearchChunks(tx, { userId, entityType, entityId });
      return;
    }
    await replaceSearchChunks(tx, {
      userId,
      entityType,
      entityId,
      title: typeof payload.title === 'string' ? payload.title : '',
      body: typeof payload.body === 'string' ? payload.body : '',
      workspaceId: payloadString(payload, 'workspaceId') ?? event.workspaceId,
      nodeId: payloadString(payload, 'nodeId'),
    });
  },
};

export const builtInOutboxConsumers: readonly OutboxConsumer[] = [
  settingsCacheInvalidationConsumer,
  searchProjectionConsumer,
];
