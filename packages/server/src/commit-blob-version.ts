import { and, eq, isNull, sql } from 'drizzle-orm';
import { BlobUploadError, type BlobUploadResult, type Db } from './blob-upload';
import { lockBlobSha } from './blob-upload-lock-blob-sha';
import { blobs, fileVersions, nodes } from './db/schema';
import { derivativeKindsForUpload } from './jobs/derivative-plan';
import { enqueueMediaDerivative } from './jobs/enqueue-media-derivative';
import {
  allocateNodeSiblingName,
  liveSiblingNamesLower,
  lockNodeSiblingScope,
} from './node-sibling-name';
import { writeAuditAndOutbox } from './write-audit-and-outbox';

export interface CommitBlobVersionInput {
  userId: string;
  workspaceId: string;
  nodeId?: string | undefined;
  name?: string | undefined;
  existingNodeName?: string | null | undefined;
  versionName?: string | undefined;
  contentType?: string | null | undefined;
  sha256: string;
  sizeBytes: number;
  storageKey: string;
  deduped: boolean;
  requestId?: string | null | undefined;
}

/**
 * Catalogue + file_versions + derivative jobs + audit/outbox
 * `blob.uploaded` in one transaction — the commit every upload path
 * (in-band, presigned multipart) lands through, so a derivative or
 * index event is queued exactly when the version it describes
 * commits, and a rolled-back upload queues nothing.
 */
export async function commitBlobVersion(
  db: Db,
  input: CommitBlobVersionInput,
): Promise<BlobUploadResult> {
  const { sha256 } = input;
  return db.transaction(async (tx) => {
    await lockBlobSha(tx, sha256);
    await tx
      .insert(blobs)
      .values({
        sha256,
        sizeBytes: input.sizeBytes,
        contentType: input.contentType ?? null,
        storageKey: input.storageKey,
      })
      .onConflictDoNothing({ target: blobs.sha256 });
    const [catalogue] = await tx
      .select({ sizeBytes: blobs.sizeBytes, storageKey: blobs.storageKey })
      .from(blobs)
      .where(eq(blobs.sha256, sha256))
      .limit(1);
    if (!catalogue || catalogue.sizeBytes !== input.sizeBytes) {
      throw new BlobUploadError('CONFLICT', `blob ${sha256} catalogue size mismatch`);
    }

    let nodeId = input.nodeId;
    if (!nodeId) {
      // Unique live sibling names (§1): a second upload of the same
      // filename gets the next free root name, never an index error.
      await lockNodeSiblingScope(tx, input.userId);
      const taken = await liveSiblingNamesLower(tx, { ownerId: input.userId, parentId: null });
      const name = allocateNodeSiblingName(taken, input.name?.trim() || sha256.slice(0, 12));
      const [node] = await tx
        .insert(nodes)
        .values({
          ownerId: input.userId,
          workspaceId: input.workspaceId,
          kind: 'file',
          name,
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
      name: input.versionName?.trim() ? input.versionName.trim() : null,
      blobSha: sha256,
      createdBy: input.userId,
    });
    const derivativeJobs: BlobUploadResult['derivativeJobs'] = [];
    for (const kind of derivativeKindsForUpload({
      contentType: input.contentType,
      name: input.name ?? input.existingNodeName,
    })) {
      const queued = await enqueueMediaDerivative(tx, {
        nodeId,
        workspaceId: input.workspaceId,
        userId: input.userId,
        sourceSha: sha256,
        derivativeKind: kind,
        requestId: input.requestId ?? null,
      });
      derivativeJobs.push({ kind, jobId: queued.id, deduped: queued.deduped });
    }
    await writeAuditAndOutbox(tx, {
      userId: input.userId,
      actorType: 'user',
      actorId: input.userId,
      action: 'blob.uploaded',
      entityType: 'node',
      entityId: nodeId,
      metadata: {
        sha256,
        sizeBytes: input.sizeBytes,
        versionNo,
        deduped: input.deduped,
        derivativeKinds: derivativeJobs.map((job) => job.kind),
      },
      requestId: input.requestId ?? null,
      topic: 'blob.uploaded',
      payload: { workspaceId: input.workspaceId, nodeId, sha256, versionNo },
    });
    return {
      sha256,
      sizeBytes: input.sizeBytes,
      storageKey: catalogue.storageKey,
      deduped: input.deduped,
      nodeId,
      versionNo,
      derivativeJobs,
    };
  });
}
