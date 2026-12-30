import {
  blobs,
  clipboardItems,
  dbExportSchedules,
  docVersions,
  fileVersions,
  mediaDerivatives,
  musicTracks,
  nodes,
  videoLibraryItems,
  workspaceMembers,
} from '@dockflow/client/db/schema';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { writeAuditAndOutbox } from './audit-outbox';
import {
  assertWithinQuota,
  BLOB_GC_GRACE_MS,
  type BlobStore,
  blobGcCandidates,
  sha256Hex,
} from './blob-store';
import { type DerivativeKind, derivativeKindsForUpload } from './jobs/derivative-plan';
import { enqueueMediaDerivative } from './jobs/enqueue-media-derivative';
import {
  allocateNodeSiblingName,
  liveSiblingNamesLower,
  lockNodeSiblingScope,
} from './node-sibling-name';
import type { requireDb } from './procedure';

/**
 * Blob upload wiring + GC job (DB-8, database-contracts §10).
 *
 * Upload: membership check → quota check → bytes to the store
 * (content-addressed, deduped) → one transaction inserting the
 * catalogue row (dedup on conflict), the next `file_versions` row for
 * the node, the audit/outbox event, and the derivative jobs the
 * upload plan calls for (thumbnail/waveform/proxy, §9) — so a
 * derivative is queued exactly when the version it describes
 * commits, and a rolled-back upload queues nothing. A per-sha
 * advisory lock
 * serializes upload against GC so a blob being re-referenced can
 * never be collected underneath the upload.
 *
 * GC: catalogue rows with zero derived references (file_versions +
 * doc_versions + media_derivatives + scheduled-export downloads +
 * registered music/video rows + clipboard image copies)
 * past the grace
 * period are deleted first, then
 * their bytes — a crash leaves dangling bytes (cheap, re-collectable
 * by key scan) rather than a catalogue row pointing at missing bytes
 * (broken). The delete re-checks references under the same advisory
 * lock, so a reference inserted after candidate selection wins.
 */

type Db = ReturnType<typeof requireDb>;

export class BlobUploadError extends Error {
  readonly code: 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'BAD_REQUEST';
  constructor(code: BlobUploadError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

interface BlobUploadInput {
  userId: string;
  workspaceId: string;
  /** Existing node to version; omitted creates a `file` node. */
  nodeId?: string | undefined;
  name?: string | undefined;
  /** Named version label (§10); null/omitted = ordinary upload version. */
  versionName?: string | undefined;
  contentType?: string | null | undefined;
  bytes: Uint8Array;
  /** Client-declared digest; verified against the bytes before storing. */
  expectedSha256?: string | undefined;
  /** Logical quota for the workspace; null/omitted = counted, not enforced. */
  quotaBytes?: number | null | undefined;
  /** Correlates the audit row and queued derivative jobs to the request. */
  requestId?: string | null | undefined;
}

interface BlobUploadResult {
  sha256: string;
  sizeBytes: number;
  storageKey: string;
  deduped: boolean;
  nodeId: string;
  versionNo: number;
  /** Derivative jobs queued in the upload transaction (empty for non-media). */
  derivativeJobs: { kind: DerivativeKind; jobId: number; deduped: boolean }[];
}

async function lockBlobSha(tx: { execute: Db['execute'] }, sha256: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`dockflow-blob:${sha256}`}))`);
}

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

  let existingNodeName: string | null = null;
  if (input.nodeId) {
    const [node] = await db
      .select({
        id: nodes.id,
        ownerId: nodes.ownerId,
        name: nodes.name,
        workspaceId: nodes.workspaceId,
      })
      .from(nodes)
      .where(eq(nodes.id, input.nodeId))
      .limit(1);
    if (!node) throw new BlobUploadError('NOT_FOUND', `Node ${input.nodeId} not found`);
    if (node.ownerId !== input.userId) {
      throw new BlobUploadError('FORBIDDEN', 'Node belongs to another account');
    }
    existingNodeName = node.name;
    if (node.workspaceId !== null && node.workspaceId !== input.workspaceId) {
      // Versioning a node into a different tenant would stamp
      // file_versions across the workspace boundary.
      throw new BlobUploadError('FORBIDDEN', 'Node belongs to another workspace');
    }
  }

  // Quota charges the same logical sum storage reconciliation
  // maintains (§9/D9): file versions + media derivatives + doc
  // versions. Counting file versions alone let derivative/doc bytes
  // grow past the quota unchecked.
  const usageRows = await db.execute(sql`
    select
      coalesce((select sum(b.size_bytes) from file_versions fv
        join blobs b on b.sha256 = fv.blob_sha where fv.workspace_id = ${input.workspaceId}), 0)
      + coalesce((select sum(b.size_bytes) from media_derivatives md
        join blobs b on b.sha256 = md.blob_sha where md.workspace_id = ${input.workspaceId}), 0)
      + coalesce((select sum(b.size_bytes) from doc_versions dv
        join blobs b on b.sha256 = dv.blob_sha where dv.workspace_id = ${input.workspaceId}), 0)
      as used`);
  const usage = usageRows.rows[0] as { used: string | number } | undefined;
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
      name: input.name ?? existingNodeName,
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
        sizeBytes: put.sizeBytes,
        versionNo,
        deduped: put.deduped,
        derivativeKinds: derivativeJobs.map((job) => job.kind),
      },
      requestId: input.requestId ?? null,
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
      derivativeJobs,
    };
  });
}

interface BlobGcResult {
  candidates: number;
  deletedRows: number;
  deletedBytes: number;
  keptReferenced: number;
}

/**
 * One GC pass: delete zero-reference catalogue rows past the grace
 * period and their store bytes. Bounded per pass so a huge backlog
 * drains over successive maintenance ticks instead of one long job.
 */
export async function runBlobGc(
  db: Db,
  store: BlobStore,
  options: { now?: Date; graceMs?: number; limit?: number } = {},
): Promise<BlobGcResult> {
  const now = options.now ?? new Date();
  const graceMs = options.graceMs ?? BLOB_GC_GRACE_MS;
  const limit = options.limit ?? 500;
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error(`invalid GC limit: ${limit}`);

  const catalogue = await db
    .select({ sha256: blobs.sha256, createdAt: blobs.createdAt })
    .from(blobs)
    .where(sql`${blobs.createdAt} <= ${new Date(now.getTime() - graceMs)}`)
    .limit(limit * 4);
  const referenced = new Set<string>();
  for (const table of [fileVersions, docVersions, mediaDerivatives] as const) {
    const rows = await db.selectDistinct({ sha256: table.blobSha }).from(table);
    for (const row of rows) referenced.add(row.sha256);
  }
  const exportShas = await db
    .selectDistinct({ sha256: dbExportSchedules.lastBlobSha })
    .from(dbExportSchedules)
    .where(sql`${dbExportSchedules.lastBlobSha} is not null`);
  for (const row of exportShas) if (row.sha256) referenced.add(row.sha256);
  for (const table of [musicTracks, videoLibraryItems] as const) {
    const rows = await db
      .selectDistinct({ sha256: table.blobSha })
      .from(table)
      .where(sql`${table.blobSha} is not null`);
    for (const row of rows) if (row.sha256) referenced.add(row.sha256);
  }
  const clipboardRefs = await db
    .selectDistinct({ sha256: clipboardItems.imageBlobSha })
    .from(clipboardItems)
    .where(sql`${clipboardItems.imageBlobSha} is not null`);
  for (const row of clipboardRefs) if (row.sha256) referenced.add(row.sha256);
  const candidates = blobGcCandidates({
    catalogue,
    referencedShas: referenced,
    now,
    graceMs,
  }).slice(0, limit);

  let deletedRows = 0;
  let deletedBytes = 0;
  let keptReferenced = 0;
  for (const sha256 of candidates) {
    const deleted = await db.transaction(async (tx) => {
      await lockBlobSha(tx, sha256);
      const rows = await tx
        .delete(blobs)
        .where(
          and(
            eq(blobs.sha256, sha256),
            sql`not exists (select 1 from ${fileVersions} where ${fileVersions.blobSha} = ${sha256})`,
            sql`not exists (select 1 from ${docVersions} where ${docVersions.blobSha} = ${sha256})`,
            sql`not exists (select 1 from ${mediaDerivatives} where ${mediaDerivatives.blobSha} = ${sha256})`,
            sql`not exists (select 1 from ${musicTracks} where ${musicTracks.blobSha} = ${sha256})`,
            sql`not exists (select 1 from ${videoLibraryItems} where ${videoLibraryItems.blobSha} = ${sha256})`,
            sql`not exists (select 1 from ${clipboardItems} where ${clipboardItems.imageBlobSha} = ${sha256})`,
            sql`not exists (select 1 from ${dbExportSchedules} where ${dbExportSchedules.lastBlobSha} = ${sha256})`,
          ),
        )
        .returning({ sha256: blobs.sha256 });
      return rows.length > 0;
    });
    if (!deleted) {
      keptReferenced += 1;
      continue;
    }
    deletedRows += 1;
    if (await store.delete(sha256)) deletedBytes += 1;
  }
  return { candidates: candidates.length, deletedRows, deletedBytes, keptReferenced };
}
