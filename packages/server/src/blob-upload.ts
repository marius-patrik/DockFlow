import { and, eq, isNull, sql } from 'drizzle-orm';
import { writeAuditAndOutbox } from './audit-outbox';
import {
  assertWithinQuota,
  BLOB_GC_GRACE_MS,
  type BlobStore,
  blobGcCandidates,
  sha256Hex,
} from './blob-store';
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
} from './db/schema';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { writeAuditAndOutbox } from './audit-outbox';
import {
  assertWithinQuota,
  BLOB_GC_GRACE_MS,
  type BlobMultipartPart,
  type BlobStore,
  blobGcCandidates,
  isSha256,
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
 * (content-addressed, deduped; in-band capped, or presigned
 * multipart direct-to-bucket for large files, row 27) → one
 * transaction inserting the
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

async function assertWorkspaceMembership(
  db: Db,
  input: { userId: string; workspaceId: string },
): Promise<void> {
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
}

/** Existing-node ownership/workspace gate; returns the node name. */
async function assertUploadNode(
  db: Db,
  input: { userId: string; workspaceId: string; nodeId: string },
): Promise<string> {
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
  if (node.workspaceId !== null && node.workspaceId !== input.workspaceId) {
    // Versioning a node into a different tenant would stamp
    // file_versions across the workspace boundary.
    throw new BlobUploadError('FORBIDDEN', 'Node belongs to another workspace');
  }
  return node.name;
}

async function assertUploadQuota(
  db: Db,
  input: { workspaceId: string; addBytes: number; quotaBytes?: number | null | undefined },
): Promise<void> {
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
      + coalesce((select sum(b.size_bytes) from media_derivatives md
        cross join lateral jsonb_array_elements(coalesce(md.metadata->'segments', '[]'::jsonb)) seg
        join blobs b on b.sha256 = seg->>'sha256' where md.workspace_id = ${input.workspaceId}), 0)
      + coalesce((select sum(b.size_bytes) from doc_versions dv
        join blobs b on b.sha256 = dv.blob_sha where dv.workspace_id = ${input.workspaceId}), 0)
      as used`);
  const usage = usageRows.rows[0] as { used: string | number } | undefined;
  assertWithinQuota({
    usedBytes: Number(usage?.used ?? 0),
    addBytes: input.addBytes,
    quotaBytes: input.quotaBytes ?? null,
  });
}

interface CommitBlobVersionInput {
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
async function commitBlobVersion(db: Db, input: CommitBlobVersionInput): Promise<BlobUploadResult> {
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
  await assertWorkspaceMembership(db, input);
  const existingNodeName = input.nodeId
    ? await assertUploadNode(db, { ...input, nodeId: input.nodeId })
    : null;
  await assertUploadQuota(db, {
    workspaceId: input.workspaceId,
    addBytes: input.bytes.byteLength,
    quotaBytes: input.quotaBytes,
  });
  const put = await store.put(input.bytes);
  if (put.sha256 !== sha256) {
    throw new BlobUploadError('CONFLICT', `blob store returned ${put.sha256} for ${sha256}`);
  }
  return commitBlobVersion(db, {
    userId: input.userId,
    workspaceId: input.workspaceId,
    nodeId: input.nodeId,
    name: input.name,
    existingNodeName,
    versionName: input.versionName,
    contentType: input.contentType,
    sha256,
    sizeBytes: put.sizeBytes,
    storageKey: put.storageKey,
    deduped: put.deduped,
    requestId: input.requestId,
  });
}

/** Default multipart part size; S3 minimum part (except last) is 5 MiB. */
export const MULTIPART_PART_BYTES = 8 * 1024 * 1024;
export const MULTIPART_MIN_PART_BYTES = 5 * 1024 * 1024;
/** Default large-file cap for presigned multipart (env-tunable in router). */
export const MULTIPART_MAX_BYTES = 2 * 1024 * 1024 * 1024;

interface MultipartUploadInput {
  userId: string;
  workspaceId: string;
  nodeId?: string | undefined;
  name?: string | undefined;
  versionName?: string | undefined;
  contentType?: string | null | undefined;
  /** Client-declared digest; verified server-side at completion. */
  sha256: string;
  sizeBytes: number;
  partSizeBytes?: number | undefined;
  maxBytes?: number | undefined;
  quotaBytes?: number | null | undefined;
  requestId?: string | null | undefined;
}

interface MultipartInitiateResult {
  sha256: string;
  sizeBytes: number;
  partSizeBytes: number;
  /** True when the object already exists: skip transfer, call complete. */
  deduped: boolean;
  uploadId: string | null;
  parts: { partNumber: number; url: string; expiresAt: string }[];
}

function assertMultipartShape(input: MultipartUploadInput): {
  partSizeBytes: number;
  partCount: number;
} {
  if (!input.userId.trim()) throw new BlobUploadError('BAD_REQUEST', 'userId must not be empty');
  if (!isSha256(input.sha256)) {
    throw new BlobUploadError('BAD_REQUEST', 'sha256 must be lowercase sha256 hex');
  }
  const maxBytes = input.maxBytes ?? MULTIPART_MAX_BYTES;
  if (!Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 1) {
    throw new BlobUploadError('BAD_REQUEST', `sizeBytes must be a positive integer`);
  }
  if (input.sizeBytes > maxBytes) {
    throw new BlobUploadError(
      'BAD_REQUEST',
      `sizeBytes ${input.sizeBytes} exceeds multipart cap ${maxBytes}`,
    );
  }
  const partSizeBytes = input.partSizeBytes ?? MULTIPART_PART_BYTES;
  if (
    !Number.isSafeInteger(partSizeBytes) ||
    partSizeBytes < MULTIPART_MIN_PART_BYTES ||
    partSizeBytes > 100 * 1024 * 1024
  ) {
    throw new BlobUploadError(
      'BAD_REQUEST',
      `partSizeBytes must be ${MULTIPART_MIN_PART_BYTES}..${100 * 1024 * 1024}`,
    );
  }
  const partCount = Math.ceil(input.sizeBytes / partSizeBytes);
  if (partCount > 10_000) {
    throw new BlobUploadError(
      'BAD_REQUEST',
      `multipart upload needs ${partCount} parts, over 10000`,
    );
  }
  return { partSizeBytes, partCount };
}

function requireMultipartStore(
  store: BlobStore,
): Required<
  Pick<
    BlobStore,
    | 'createMultipartUpload'
    | 'presignUploadPart'
    | 'completeMultipartUpload'
    | 'abortMultipartUpload'
    | 'hashObject'
  >
> {
  const {
    createMultipartUpload,
    presignUploadPart,
    completeMultipartUpload,
    abortMultipartUpload,
    hashObject,
  } = store;
  if (
    !createMultipartUpload ||
    !presignUploadPart ||
    !completeMultipartUpload ||
    !abortMultipartUpload ||
    !hashObject
  ) {
    throw new BlobUploadError(
      'BAD_REQUEST',
      'presigned multipart upload needs object storage (DOCKFLOW_S3_*); use the capped in-band upload on the local store',
    );
  }
  return {
    createMultipartUpload: createMultipartUpload.bind(store),
    presignUploadPart: presignUploadPart.bind(store),
    completeMultipartUpload: completeMultipartUpload.bind(store),
    abortMultipartUpload: abortMultipartUpload.bind(store),
    hashObject: hashObject.bind(store),
  };
}

/**
 * Initiate a presigned multipart upload (row 27): membership, node
 * and quota gates run before any URL is minted; an object that
 * already exists dedupes with no transfer. Part URLs are short-lived
 * grants scoped to (sha, uploadId, partNumber).
 */
export async function initiateMultipartBlobUpload(
  db: Db,
  store: BlobStore,
  input: MultipartUploadInput,
): Promise<MultipartInitiateResult> {
  const { partSizeBytes, partCount } = assertMultipartShape(input);
  const multipart = requireMultipartStore(store);
  await assertWorkspaceMembership(db, input);
  if (input.nodeId) await assertUploadNode(db, { ...input, nodeId: input.nodeId });
  await assertUploadQuota(db, {
    workspaceId: input.workspaceId,
    addBytes: input.sizeBytes,
    quotaBytes: input.quotaBytes,
  });
  const existing = await store.head(input.sha256);
  if (existing) {
    if (existing.sizeBytes !== input.sizeBytes) {
      throw new BlobUploadError(
        'CONFLICT',
        `blob ${input.sha256} exists with size ${existing.sizeBytes}, refusing ${input.sizeBytes}`,
      );
    }
    return {
      sha256: input.sha256,
      sizeBytes: input.sizeBytes,
      partSizeBytes,
      deduped: true,
      uploadId: null,
      parts: [],
    };
  }
  const created = await multipart.createMultipartUpload(input.sha256, input.contentType);
  const parts: MultipartInitiateResult['parts'] = [];
  for (let partNumber = 1; partNumber <= partCount; partNumber += 1) {
    const presigned = await multipart.presignUploadPart(input.sha256, created.uploadId, partNumber);
    parts.push({ partNumber, url: presigned.url, expiresAt: presigned.expiresAt });
  }
  return {
    sha256: input.sha256,
    sizeBytes: input.sizeBytes,
    partSizeBytes,
    deduped: false,
    uploadId: created.uploadId,
    parts,
  };
}

/**
 * Complete a presigned multipart upload: gates re-run, parts must be
 * contiguous, the bucket assembles the object, then the server
 * verifies size and streaming SHA-256 against the declared digest
 * before the catalogue/version/outbox commit. A digest mismatch
 * deletes the poisoned object so dedup can never serve it.
 */
export async function completeMultipartBlobUpload(
  db: Db,
  store: BlobStore,
  input: MultipartUploadInput & {
    uploadId?: string | null | undefined;
    parts?: readonly BlobMultipartPart[] | undefined;
  },
): Promise<BlobUploadResult> {
  assertMultipartShape(input);
  const multipart = requireMultipartStore(store);
  await assertWorkspaceMembership(db, input);
  const existingNodeName = input.nodeId
    ? await assertUploadNode(db, { ...input, nodeId: input.nodeId })
    : null;
  await assertUploadQuota(db, {
    workspaceId: input.workspaceId,
    addBytes: input.sizeBytes,
    quotaBytes: input.quotaBytes,
  });
  const uploadId = input.uploadId?.trim() ? input.uploadId.trim() : null;
  if (uploadId) {
    const parts = [...(input.parts ?? [])].sort((a, b) => a.partNumber - b.partNumber);
    if (parts.length === 0) {
      throw new BlobUploadError('BAD_REQUEST', 'multipart complete needs the uploaded parts');
    }
    for (const [index, part] of parts.entries()) {
      if (part.partNumber !== index + 1 || !part.etag.trim()) {
        throw new BlobUploadError(
          'BAD_REQUEST',
          'multipart parts must be contiguous from 1 with ETags',
        );
      }
    }
    await multipart.completeMultipartUpload(input.sha256, uploadId, parts);
  }
  const head = await store.head(input.sha256);
  if (!head) {
    throw new BlobUploadError('NOT_FOUND', `blob ${input.sha256} not in store after completion`);
  }
  if (head.sizeBytes !== input.sizeBytes) {
    throw new BlobUploadError(
      'CONFLICT',
      `blob ${input.sha256} size ${head.sizeBytes} does not match declared ${input.sizeBytes}`,
    );
  }
  const hashed = await multipart.hashObject(input.sha256);
  if (!hashed || hashed.sha256 !== input.sha256 || hashed.sizeBytes !== input.sizeBytes) {
    await store.delete(input.sha256);
    throw new BlobUploadError(
      'CONFLICT',
      `blob bytes hash to ${hashed?.sha256 ?? 'nothing'}, not declared ${input.sha256}; object deleted`,
    );
  }
  return commitBlobVersion(db, {
    userId: input.userId,
    workspaceId: input.workspaceId,
    nodeId: input.nodeId,
    name: input.name,
    existingNodeName,
    versionName: input.versionName,
    contentType: input.contentType,
    sha256: input.sha256,
    sizeBytes: head.sizeBytes,
    storageKey: head.storageKey,
    deduped: uploadId === null,
    requestId: input.requestId,
  });
}

/** Abort an in-flight multipart upload (membership-gated). */
export async function abortMultipartBlobUpload(
  db: Db,
  store: BlobStore,
  input: { userId: string; workspaceId: string; sha256: string; uploadId: string },
): Promise<{ aborted: true }> {
  if (!isSha256(input.sha256)) {
    throw new BlobUploadError('BAD_REQUEST', 'sha256 must be lowercase sha256 hex');
  }
  const multipart = requireMultipartStore(store);
  await assertWorkspaceMembership(db, input);
  await multipart.abortMultipartUpload(input.sha256, input.uploadId);
  return { aborted: true };
}

/** Default incomplete-multipart lifetime before the sweep aborts it. */
export const MULTIPART_ABORT_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Incomplete-multipart lifecycle (row 28): abort uploads initiated
 * before the grace cutoff so abandoned parts stop billing/storage.
 * Foreign keys (no sha in the key) and unknown initiation times are
 * left alone and counted, never guessed at. Bounded per pass.
 */
export async function sweepStaleMultipartUploads(
  store: BlobStore,
  options: { now?: Date; graceMs?: number; limit?: number } = {},
): Promise<{ listed: number; aborted: number; kept: number }> {
  if (!store.listMultipartUploads || !store.abortMultipartUpload) {
    return { listed: 0, aborted: 0, kept: 0 };
  }
  const now = options.now ?? new Date();
  const graceMs = options.graceMs ?? MULTIPART_ABORT_GRACE_MS;
  const limit = options.limit ?? 500;
  const listings = await store.listMultipartUploads();
  let aborted = 0;
  let kept = 0;
  for (const listing of listings) {
    const stale =
      listing.sha256 !== null &&
      listing.initiatedAt !== null &&
      listing.initiatedAt.getTime() <= now.getTime() - graceMs;
    if (!stale || aborted >= limit) {
      kept += 1;
      continue;
    }
    await store.abortMultipartUpload(listing.sha256 as string, listing.uploadId);
    aborted += 1;
  }
  return { listed: listings.length, aborted, kept };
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
  // HLS segment blobs are referenced through the derivative manifest
  // (metadata.segments), not a blob_sha column.
  const segmentRefs = await db.execute(sql`
    select distinct seg->>'sha256' as sha256
    from media_derivatives md
    cross join lateral jsonb_array_elements(coalesce(md.metadata->'segments', '[]'::jsonb)) seg
    where seg->>'sha256' is not null`);
  for (const row of segmentRefs.rows as { sha256: string }[]) referenced.add(row.sha256);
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
            sql`not exists (select 1 from ${mediaDerivatives} where ${mediaDerivatives.metadata} -> 'segments' @> jsonb_build_array(jsonb_build_object('sha256', ${sha256}::text)))`,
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
