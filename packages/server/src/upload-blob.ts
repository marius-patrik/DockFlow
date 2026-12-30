import { blobs, fileVersions, nodes, workspaceMembers } from '@dockflow/client/db/schema';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { assertWithinQuota } from './assert-within-quota';
import type { BlobStore } from './blob-store';
import {
  BlobUploadError,
  type BlobUploadInput,
  type BlobUploadResult,
  type Db,
} from './blob-upload';
import { lockBlobSha } from './blob-upload-lock-blob-sha';
import { sha256Hex } from './sha256-hex';
import { writeAuditAndOutbox } from './write-audit-and-outbox';

export async function uploadBlob(
  db: Db,
  store: BlobStore,
  input: BlobUploadInput,
): Promise<BlobUploadResult> {
  if (!input.userId.trim()) throw new BlobUploadError('BAD_REQUEST', 'userId must not be empty');
  const sha256 = sha256Hex(input.bytes);
  if (input.expectedSha256 && input.expectedSha256 !== sha256) {
    throw new BlobUploadError(
      'BAD_REQUEST',
      `declared sha256 ${input.expectedSha256} does not match uploaded bytes ${sha256}`,
    );
  }

  const [membership] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, input.workspaceId),
        eq(workspaceMembers.userId, input.userId),
      ),
    )
    .limit(1);
  if (!membership) {
    throw new BlobUploadError('FORBIDDEN', 'Workspace membership required to upload blobs');
  }

  if (input.nodeId) {
    const [node] = await db
      .select({ id: nodes.id, ownerId: nodes.ownerId, workspaceId: nodes.workspaceId })
      .from(nodes)
      .where(eq(nodes.id, input.nodeId))
      .limit(1);
    if (!node) throw new BlobUploadError('NOT_FOUND', `Node ${input.nodeId} not found`);
    if (node.ownerId !== input.userId) {
      throw new BlobUploadError('FORBIDDEN', 'Node belongs to another account');
    }
    if (node.workspaceId !== null && node.workspaceId !== input.workspaceId) {
      // Versioning a node into a different tenant would stamp
      // file_versions across the workspace boundary.
      throw new BlobUploadError('FORBIDDEN', 'Node belongs to another workspace');
    }
  }

  const [usage] = await db
    .select({ used: sql<number>`coalesce(sum(${blobs.sizeBytes}), 0)` })
    .from(fileVersions)
    .innerJoin(blobs, eq(blobs.sha256, fileVersions.blobSha))
    .where(eq(fileVersions.workspaceId, input.workspaceId));
  assertWithinQuota({
    usedBytes: Number(usage?.used ?? 0),
    addBytes: input.bytes.byteLength,
    quotaBytes: input.quotaBytes ?? null,
  });

  const put = await store.put(input.bytes);
  if (put.sha256 !== sha256) {
    throw new BlobUploadError('CONFLICT', `blob store returned ${put.sha256} for ${sha256}`);
  }

  return db.transaction(async (tx) => {
    await lockBlobSha(tx, sha256);
    await tx
      .insert(blobs)
      .values({
        sha256,
        sizeBytes: put.sizeBytes,
        contentType: input.contentType ?? null,
        storageKey: put.storageKey,
      })
      .onConflictDoNothing({ target: blobs.sha256 });
    const [catalogue] = await tx
      .select({ sizeBytes: blobs.sizeBytes, storageKey: blobs.storageKey })
      .from(blobs)
      .where(eq(blobs.sha256, sha256))
      .limit(1);
    if (!catalogue || catalogue.sizeBytes !== put.sizeBytes) {
      throw new BlobUploadError('CONFLICT', `blob ${sha256} catalogue size mismatch`);
    }

    let nodeId = input.nodeId;
    if (!nodeId) {
      const [node] = await tx
        .insert(nodes)
        .values({
          ownerId: input.userId,
          workspaceId: input.workspaceId,
          kind: 'file',
          name: input.name?.trim() || sha256.slice(0, 12),
        })
        .returning({ id: nodes.id });
      if (!node) throw new BlobUploadError('CONFLICT', 'node creation failed');
      nodeId = node.id;
    } else {
      // Serialize version allocation per node, and stamp a legacy
      // unstamped node into this workspace so inherited read access
      // resolves for members from now on.
      await tx
        .update(nodes)
        .set({ workspaceId: input.workspaceId })
        .where(and(eq(nodes.id, nodeId), isNull(nodes.workspaceId)));
      await tx.select({ id: nodes.id }).from(nodes).where(eq(nodes.id, nodeId)).for('update');
    }

    const [latest] = await tx
      .select({ versionNo: sql<number>`coalesce(max(${fileVersions.versionNo}), 0)` })
      .from(fileVersions)
      .where(eq(fileVersions.nodeId, nodeId));
    const versionNo = Number(latest?.versionNo ?? 0) + 1;
    await tx.insert(fileVersions).values({
      nodeId,
      workspaceId: input.workspaceId,
      versionNo,
      blobSha: sha256,
      createdBy: input.userId,
    });
    await writeAuditAndOutbox(tx, {
      userId: input.userId,
      actorType: 'user',
      actorId: input.userId,
      action: 'blob.uploaded',
      entityType: 'node',
      entityId: nodeId,
      metadata: { sha256, sizeBytes: put.sizeBytes, versionNo, deduped: put.deduped },
      topic: 'blob.uploaded',
      payload: { workspaceId: input.workspaceId, nodeId, sha256, versionNo },
    });
    return {
      sha256,
      sizeBytes: put.sizeBytes,
      storageKey: catalogue.storageKey,
      deduped: put.deduped,
      nodeId,
      versionNo,
    };
  });
}
