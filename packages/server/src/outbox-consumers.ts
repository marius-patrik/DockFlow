import { auditEvents } from '@dockflow/client/db/audit-schema';
import { blobs, fileVersions } from '@dockflow/client/db/blob-schema';
import { mcpTokens } from '@dockflow/client/db/mcp-token-schema';
import { nodes } from '@dockflow/client/db/nodes-schema';
import { and, eq, sql } from 'drizzle-orm';
import { deleteSearchChunks } from './delete-search-chunks';
import type { OutboxConsumer } from './outbox-relay';
import { replaceSearchChunks } from './replace-search-chunks';
import { settingsCache, settingsCacheKey } from './settings-cache';

/**
 * Built-in outbox consumers (DB slice 3, issue #296). Each consumer
 * is idempotent and order-tolerant, as the relay's at-least-once
 * delivery requires. Malformed payloads and state that contradicts
 * the event throw: the relay retries with backoff and dead-letters
 * visibly (`last_error` kept) instead of silently dropping the
 * event. Every lookup is owner/workspace scoped from the event row
 * itself, never trusted from the payload alone.
 * Search projection rebuilds are consumed below (`search.reindex` /
 * `search.remove`).
 */

function payloadString(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key];
  return typeof value === 'string' && value.trim() ? value : null;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

function requirePayload(
  eventId: number,
  topic: string,
  fields: Record<string, string | null>,
): Record<string, string> {
  const missing = Object.entries(fields)
    .filter(([, value]) => value === null)
    .map(([key]) => key);
  if (missing.length > 0) {
    throw new Error(`${topic} event ${eventId}: ${missing.join(', ')} required`);
  }
  return fields as Record<string, string>;
}

function invalidateAccountCache(userId: string, workspaceId: string | null): void {
  settingsCache.invalidate(settingsCacheKey(userId));
  if (workspaceId) {
    settingsCache.invalidate(settingsCacheKey(userId, workspaceId));
    settingsCache.invalidatePrefix(`settings:v1:ws:${workspaceId}:`);
  }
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
 * A committed blob upload (`blob-upload.ts` writes catalogue +
 * `file_versions` + this event in one transaction) is verified
 * against the catalogue and indexed for search in the relay
 * transaction, so the delivery ledger makes the projection
 * exactly-once. The version row must match node, workspace, digest
 * and node owner exactly — a mismatch means the event does not
 * describe committed state and dead-letters instead of indexing
 * another tenant's file. A superseded version verifies and leaves
 * the newer version's chunks alone (order-tolerant redelivery); a
 * trashed node clears its chunks.
 */
export const blobUploadedConsumer: OutboxConsumer = {
  name: 'blob-uploaded-index',
  topics: ['blob.uploaded'],
  handle: async (event, tx) => {
    const payload = (event.payload ?? {}) as Record<string, unknown>;
    const {
      userId = '',
      workspaceId = '',
      nodeId = '',
      sha256 = '',
    } = requirePayload(event.id, event.topic, {
      userId: event.userId,
      workspaceId: payloadString(payload, 'workspaceId') ?? event.workspaceId,
      nodeId: payloadString(payload, 'nodeId'),
      sha256: payloadString(payload, 'sha256'),
    });
    const versionNo = payload.versionNo;
    if (
      !UUID_PATTERN.test(workspaceId) ||
      !UUID_PATTERN.test(nodeId) ||
      !SHA256_PATTERN.test(sha256) ||
      typeof versionNo !== 'number' ||
      !Number.isSafeInteger(versionNo) ||
      versionNo < 1
    ) {
      throw new Error(
        `blob.uploaded event ${event.id}: workspaceId/nodeId must be UUIDs, sha256 a hex digest, versionNo a positive integer`,
      );
    }
    const [row] = await tx
      .select({
        nodeName: nodes.name,
        nodeKind: nodes.kind,
        nodeDeletedAt: nodes.deletedAt,
        contentType: blobs.contentType,
        sizeBytes: blobs.sizeBytes,
      })
      .from(fileVersions)
      .innerJoin(blobs, eq(blobs.sha256, fileVersions.blobSha))
      .innerJoin(nodes, eq(nodes.id, fileVersions.nodeId))
      .where(
        and(
          eq(fileVersions.nodeId, nodeId),
          eq(fileVersions.versionNo, versionNo),
          eq(fileVersions.blobSha, sha256),
          eq(fileVersions.workspaceId, workspaceId),
          eq(nodes.ownerId, userId),
        ),
      )
      .limit(1);
    if (!row) {
      throw new Error(
        `blob.uploaded event ${event.id}: no file version ${versionNo} of node ${nodeId} in workspace ${workspaceId} for its owner`,
      );
    }
    if (row.nodeDeletedAt) {
      // Empty body clears the entity's chunks (search-projection contract).
      await replaceSearchChunks(tx, {
        userId,
        entityType: 'node',
        entityId: nodeId,
        title: '',
        body: '',
      });
      return;
    }
    const [latest] = await tx
      .select({
        versionNo: sql<number>`coalesce(max(${fileVersions.versionNo}), 0)`,
      })
      .from(fileVersions)
      .where(eq(fileVersions.nodeId, nodeId));
    if (Number(latest?.versionNo ?? 0) > versionNo) return;
    await replaceSearchChunks(tx, {
      userId: userId,
      entityType: 'node',
      entityId: nodeId,
      title: row.nodeName,
      body: [row.nodeName, row.nodeKind, row.contentType, `version ${versionNo}`]
        .filter((part): part is string => Boolean(part?.trim()))
        .join(' '),
      workspaceId,
      nodeId,
    });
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

/**
 * Every MCP write is audited in the same transaction as this event
 * (`mcp/call-tool.ts`, database.md §22). The consumer proves that
 * audit row exists — correlated by request id, owner, tool and
 * actor — so a write whose audit trail is missing dead-letters
 * visibly instead of passing as recorded, then drops the actor's
 * cached account state on this instance: an MCP write may have
 * changed settings through any tool, and the next read must see it.
 */
export const mcpWriteConsumer: OutboxConsumer = {
  name: 'mcp-write-audit-verify',
  topics: ['mcp.write'],
  handle: async (event, tx) => {
    const payload = (event.payload ?? {}) as Record<string, unknown>;
    const {
      userId = '',
      tool = '',
      actorId = '',
      requestId = '',
    } = requirePayload(event.id, event.topic, {
      userId: event.userId,
      tool: payloadString(payload, 'tool'),
      actorId: payloadString(payload, 'actorId'),
      requestId: event.requestId,
    });
    const [audit] = await tx
      .select({ id: auditEvents.id })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.requestId, requestId),
          eq(auditEvents.userId, userId),
          eq(auditEvents.entityType, 'mcp_tool'),
          eq(auditEvents.entityId, tool),
          eq(auditEvents.actorId, actorId),
        ),
      )
      .limit(1);
    if (!audit) {
      throw new Error(
        `mcp.write event ${event.id}: no audit row for tool ${tool} request ${requestId}`,
      );
    }
    invalidateAccountCache(userId, event.workspaceId);
  },
};

/**
 * MCP token creation/revocation (`mcp/router.ts`). Token auth reads
 * Postgres on every request, so revocation already fails closed;
 * this consumer drops the owner's cached account state on every
 * relay instance and verifies the token row matches the event — a
 * `revoked` event whose token is still active is a security-relevant
 * inconsistency and dead-letters instead of being waved through. A
 * `created` event delivered after a later revocation still verifies
 * (order-tolerant): the row exists and belongs to the owner.
 */
export const mcpTokenChangedConsumer: OutboxConsumer = {
  name: 'mcp-token-changed-invalidate',
  topics: ['mcp.token.changed'],
  handle: async (event, tx) => {
    const payload = (event.payload ?? {}) as Record<string, unknown>;
    const {
      userId = '',
      tokenId = '',
      change = '',
    } = requirePayload(event.id, event.topic, {
      userId: event.userId,
      tokenId: payloadString(payload, 'tokenId'),
      change: payloadString(payload, 'change'),
    });
    if (change !== 'created' && change !== 'revoked') {
      throw new Error(
        `mcp.token.changed event ${event.id}: change must be created or revoked, got ${JSON.stringify(change)}`,
      );
    }
    const [token] = await tx
      .select({ revokedAt: mcpTokens.revokedAt })
      .from(mcpTokens)
      .where(and(eq(mcpTokens.id, tokenId), eq(mcpTokens.userId, userId)))
      .limit(1);
    if (!token) {
      throw new Error(
        `mcp.token.changed event ${event.id}: token ${tokenId} not found for its owner`,
      );
    }
    if (change === 'revoked' && !token.revokedAt) {
      throw new Error(
        `mcp.token.changed event ${event.id}: token ${tokenId} is still active after revocation`,
      );
    }
    invalidateAccountCache(userId, event.workspaceId);
  },
};

export const builtInOutboxConsumers: readonly OutboxConsumer[] = [
  settingsCacheInvalidationConsumer,
  blobUploadedConsumer,
  searchProjectionConsumer,
  mcpWriteConsumer,
  mcpTokenChangedConsumer,
];
