/**
 * DB wiring integration suite (issues #296/#297/#298/#323): nodes
 * backfill, blob upload + GC, idempotency expiry sweep, chat seq
 * legacy backfill, same-transaction audit, JSONB-inside queries,
 * outbox rollback atomicity, concurrent-edit conflict, seq
 * ordering under equal timestamps, partial-unique restore conflict
 * and EXPLAIN plan assertions on the hot reads (database.md §13/§20) — against
 * real Postgres (DATABASE_URL; CI build shard provides it and `db:push` creates the
 * schema). Every job runs twice where idempotence is the contract.
 *
 * Run: DATABASE_URL=postgres://… bun run .dev/scripts/db-wiring-smoke.ts
 */
import { spawnSync } from 'node:child_process';
import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { blankDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { syncCadProject } from '@dockflow/server/cad-project-metadata';
import {
  ensureConversationParticipant,
  listConversationParticipants,
} from '@dockflow/server/conversation-participants';
import { pdfAnnotations } from '@dockflow/server/db/pdf-schema';
import { assignNodeTag } from '@dockflow/server/node-comments-tags';
import { revokeShareLink } from '@dockflow/server/node-sharing';
import { syncDocumentSubtype, syncSheetSubtype } from '@dockflow/server/node-subtypes';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { Client } from 'pg';
import sharp from 'sharp';
import { agentRouter } from '../../packages/server/src/agent';
import { allocateAgentSeq } from '../../packages/server/src/agent/allocate-agent-seq';
import { ensureAgentSeq } from '../../packages/server/src/agent/ensure-agent-seq';
import { appendDocUpdate } from '../../packages/server/src/append-doc-update';
import { assertWriteBaseCurrent } from '../../packages/server/src/assert-write-base-current';
import { backfillClipboardImages } from '../../packages/server/src/backfill-clipboard-images';
import { backfillNodes } from '../../packages/server/src/backfill-nodes';
import { blenderRouter } from '../../packages/server/src/blender';
import { blobStorageKey } from '../../packages/server/src/blob-storage-key';
import { type BlobStore, LocalBlobStore } from '../../packages/server/src/blob-store';
import { listBrowserBookmarks } from '../../packages/server/src/browser/list-browser-bookmarks';
import { listBrowserDownloads } from '../../packages/server/src/browser/list-browser-downloads';
import { listBrowserHistory } from '../../packages/server/src/browser/list-browser-history';
import { cadRouter } from '../../packages/server/src/cad';
import { compactDocNode } from '../../packages/server/src/compact-doc-node';
import { completeMultipartBlobUpload } from '../../packages/server/src/complete-multipart-blob-upload';
import {
  advanceParticipantReadCursor,
  setParticipantMuted,
} from '../../packages/server/src/conversation-participants';
import { databaseRouter } from '../../packages/server/src/database';
import { collectDbObservability } from '../../packages/server/src/database/collect-db-observability';
import { collectIndexAudit } from '../../packages/server/src/database/collect-index-audit';
import { user } from '../../packages/server/src/db/auth-schema';
import {
  browserBookmarks,
  browserDownloads,
  browserHistory,
} from '../../packages/server/src/db/browser-schema';
import { getDb } from '../../packages/server/src/db/index';
import {
  keychainItems,
  keychainShares,
  keychainVaults,
} from '../../packages/server/src/db/keychain-schema';
import {
  nodeComments,
  nodeTags,
  tags,
} from '../../packages/server/src/db/node-comments-tags-schema';
import {
  documents,
  sheetCells,
  sheets,
  sheetTabs,
} from '../../packages/server/src/db/node-subtypes-schema';
import { reconcileWorkspaceStorage } from '../../packages/server/src/db/reconcile-workspace-storage';
import {
  agentMessages,
  auditEvents,
  blobs,
  clipboardItems,
  conversationParticipants,
  conversations,
  diagrams,
  docSnapshots,
  docUpdates,
  documentStates,
  docVersions,
  fileVersions,
  idempotencyKeys,
  jobs,
  layouts,
  mcpTokens,
  mediaDerivatives,
  musicPlaylistItems,
  musicPlaylists,
  musicTracks,
  nodeShares,
  nodes,
  outboxEvents,
  searchChunks,
  shareLinks,
  sheetWorkbooks,
  userSettings,
  workspaceMembers,
  workspaces,
} from '../../packages/server/src/db/schema';
import { SETTINGS_LAYOUTS_TRANSFORM_SQL } from '../../packages/server/src/db/settings-layouts-rows-sql';
import { stagedBulkInsert } from '../../packages/server/src/db/staged-bulk-insert';
import { blenderScenes } from '../../packages/server/src/db/tables/blender-scenes';
import { cadDesigns } from '../../packages/server/src/db/tables/cad-designs';
import { cadProjects } from '../../packages/server/src/db/tables/cad-projects';
import { dbConnections } from '../../packages/server/src/db/tables/db-connections';
import { gitRefs } from '../../packages/server/src/db/tables/git-refs';
import { gitRepos } from '../../packages/server/src/db/tables/git-repos';
import { illustratorDocuments } from '../../packages/server/src/db/tables/illustrator-documents';
import { presentations } from '../../packages/server/src/db/tables/presentations';
import { videoBookmarks } from '../../packages/server/src/db/tables/video-bookmarks';
import { workspaceSettings } from '../../packages/server/src/db/tables/workspace-settings';
import { diagramsRouter } from '../../packages/server/src/diagrams';
import { docSnapshotStatus } from '../../packages/server/src/doc-snapshot-status';
import { documentRouter } from '../../packages/server/src/document';
import { ensureUserWorkspace } from '../../packages/server/src/ensure-user-workspace';
import { fileNodeId } from '../../packages/server/src/file-node-id';
import { syncGitRepoMirror } from '../../packages/server/src/git-repo-mirror';
import { illustratorRouter } from '../../packages/server/src/illustrator';
import { initiateMultipartBlobUpload } from '../../packages/server/src/initiate-multipart-blob-upload';
import { accountErasureHandler } from '../../packages/server/src/jobs/account-erasure-handler';
import { builtInJobHandlers } from '../../packages/server/src/jobs/built-in-job-handlers';
import { claimJobs } from '../../packages/server/src/jobs/claim-jobs';
import { completeJob } from '../../packages/server/src/jobs/complete-job';
import { createJobsStore } from '../../packages/server/src/jobs/create-jobs-store';
import { enqueueAccountErasure } from '../../packages/server/src/jobs/enqueue-account-erasure';
import { enqueueJob } from '../../packages/server/src/jobs/enqueue-job';
import { enqueueMediaDerivative } from '../../packages/server/src/jobs/enqueue-media-derivative';
import { enqueueWorkspaceErasure } from '../../packages/server/src/jobs/enqueue-workspace-erasure';
import { enqueueWorkspaceExport } from '../../packages/server/src/jobs/enqueue-workspace-export';
import { failJob } from '../../packages/server/src/jobs/fail-job';
import { runJobsOnce } from '../../packages/server/src/jobs/run-jobs-once';
import { keychainRouter } from '../../packages/server/src/keychain';
import { legacyNodeId } from '../../packages/server/src/legacy-node-id';
import { listClipboardItems } from '../../packages/server/src/list-clipboard-items';
import { listNodeAncestors } from '../../packages/server/src/list-node-ancestors';
import { listNodeSubtree } from '../../packages/server/src/list-node-subtree';
import { listOutboxAfter } from '../../packages/server/src/list-outbox-after';
import { loadDocSnapshotTail } from '../../packages/server/src/load-doc-snapshot-tail';
import { moveNode } from '../../packages/server/src/move-node';
import { syncMusicPlaylistItems } from '../../packages/server/src/music/sync-music-playlist-items';
import {
  requireNodeCapability,
  resolveNodeCapability,
} from '../../packages/server/src/node-access';
import {
  accessibleNode,
  addNodeComment,
  createNodeComment,
  deleteNodeComment,
  deleteTag,
  editNodeComment,
  ensureTag,
  listNodeComments,
  listNodeTags,
  listWorkspaceTags,
  setNodeCommentResolved,
  tagNode,
  untagNode,
} from '../../packages/server/src/node-comments-tags';
import {
  createShareLink,
  effectiveNodeShareRole,
  grantNodeShare,
  hashShareToken,
  resolveShareLink,
  revokeNodeShare,
} from '../../packages/server/src/node-sharing';
import { syncNodeIdentity, trashNodeIdentity } from '../../packages/server/src/nodes-writer';
import { pdfRouter } from '../../packages/server/src/pdf';
import { ensurePersonalWorkspaceId } from '../../packages/server/src/personal-workspace';
import { presentationsRouter } from '../../packages/server/src/presentations';
import { profilesRouter } from '../../packages/server/src/profiles';
import { replaceSearchChunks } from '../../packages/server/src/replace-search-chunks';
import { resolveDocSnapshotPolicy } from '../../packages/server/src/resolve-doc-snapshot-policy';
import { restoreNode } from '../../packages/server/src/restore-node';
import { runBlobGc } from '../../packages/server/src/run-blob-gc';
import {
  SEARCH_EMBEDDING_DIMENSIONS,
  searchProjection,
} from '../../packages/server/src/search-projection';
import { readUserSettings } from '../../packages/server/src/settings-rows/read-user-settings';
import { readWorkspaceSettings } from '../../packages/server/src/settings-rows/read-workspace-settings';
import { writeUserSettings } from '../../packages/server/src/settings-rows/write-user-settings';
import { writeWorkspaceSettings } from '../../packages/server/src/settings-rows/write-workspace-settings';
import { sha256Hex } from '../../packages/server/src/sha256-hex';
import { sheetRouter } from '../../packages/server/src/sheet';
import { sweepExpiredIdempotencyKeys } from '../../packages/server/src/sweep-expired-idempotency-keys';
import { uploadBlob } from '../../packages/server/src/upload-blob';
import { listNodeVersions } from '../../packages/server/src/version-history/list-node-versions';
import { pruneNodeVersions } from '../../packages/server/src/version-history/prune-node-versions';
import { restoreDocVersion } from '../../packages/server/src/version-history/restore-doc-version';
import { restoreFileVersion } from '../../packages/server/src/version-history/restore-file-version';
import { videoRouter } from '../../packages/server/src/video';
import { writeAuditAndOutbox } from '../../packages/server/src/write-audit-and-outbox';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

if (!process.env.DATABASE_URL) {
  console.error('FAIL  DATABASE_URL is required for the DB wiring suite');
  process.exit(1);
}
const db = getDb();
if (!db) {
  console.error('FAIL  getDb() returned null with DATABASE_URL set');
  process.exit(1);
}

const suffix = `${process.pid}-${Date.now().toString(36)}`;
const userId = `dbwiring-${suffix}`;
const otherId = `dbwiring-other-${suffix}`;
const blobRoot = await mkdtemp(path.join(tmpdir(), 'dockflow-db-wiring-'));
const store = new LocalBlobStore(blobRoot);
const createdShas: string[] = [];
let smokeWorkspaceId: string | null = null;

try {
  await db.insert(user).values([
    { id: userId, name: 'DB Wiring', email: `${userId}@test.invalid`, emailVerified: true },
    { id: otherId, name: 'DB Other', email: `${otherId}@test.invalid`, emailVerified: true },
  ]);
  const [workspace] = await db
    .insert(workspaces)
    .values({ ownerId: userId, name: 'Wiring', slug: `wiring-${suffix}` })
    .returning();
  if (!workspace) throw new Error('workspace seed failed');
  smokeWorkspaceId = workspace.id;
  await db.insert(workspaceMembers).values({
    workspaceId: workspace.id,
    userId,
    role: 'owner',
  });

  // --- Workspace shape (database.md §23): live-DB verification -------
  // kind defaults to shared, storage_bytes to 0; the CHECKs and the
  // one-live-personal / owner-slug uniques refuse bad rows in
  // Postgres itself, not just in TypeScript.
  check(
    'workspace defaults: kind=shared, storage_bytes=0',
    workspace.kind === 'shared' && workspace.storageBytes === 0,
    `${workspace.kind}/${workspace.storageBytes}`,
  );
  const refused = async (name: string, attempt: () => Promise<unknown>) => {
    let threw = false;
    try {
      await attempt();
    } catch {
      threw = true;
    }
    check(name, threw);
  };
  await refused('workspace kind outside personal|shared is refused', () =>
    db.insert(workspaces).values({
      ownerId: userId,
      name: 'Bad kind',
      slug: `bad-kind-${suffix}`,
      kind: 'team',
    }),
  );
  await refused('negative storage_bytes is refused', () =>
    db.insert(workspaces).values({
      ownerId: userId,
      name: 'Bad storage',
      slug: `bad-storage-${suffix}`,
      storageBytes: -1,
    }),
  );
  await refused('non-kebab slug is refused', () =>
    db.insert(workspaces).values({ ownerId: userId, name: 'Bad slug', slug: 'Bad Slug!' }),
  );
  await refused('duplicate owner slug is refused', () =>
    db.insert(workspaces).values({ ownerId: userId, name: 'Dupe', slug: workspace.slug }),
  );
  await refused('member role outside owner|admin|member is refused', () =>
    db
      .insert(workspaceMembers)
      .values({ workspaceId: workspace.id, userId: otherId, role: 'root' }),
  );
  const personalId = await ensurePersonalWorkspaceId(db, userId);
  const personalAgain = await ensurePersonalWorkspaceId(db, userId);
  const [personal] = await db.select().from(workspaces).where(eq(workspaces.id, personalId));
  check(
    'personal workspace ensured once, kind=personal, owner member enrolled',
    personalId === personalAgain && personal?.kind === 'personal' && personal?.ownerId === userId,
  );
  await refused('second live personal workspace for one owner is refused', () =>
    db.insert(workspaces).values({
      ownerId: userId,
      name: 'Personal 2',
      slug: `personal-2-${suffix}`,
      kind: 'personal',
    }),
  );
  const [throwaway] = await db
    .insert(workspaces)
    .values({ ownerId: userId, name: 'Throwaway', slug: `throwaway-${suffix}` })
    .returning();
  if (!throwaway) throw new Error('throwaway workspace seed failed');
  await db.insert(workspaceMembers).values({
    workspaceId: throwaway.id,
    userId: otherId,
    role: 'member',
  });
  await db.delete(workspaces).where(eq(workspaces.id, throwaway.id));
  const orphanMembers = await db
    .select()
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, throwaway.id));
  check('deleting a workspace cascades its members', orphanMembers.length === 0);

  // --- Collab shape (database.md §23): live-DB verification ----------
  // doc_updates append + hash dedupe, doc_versions named/throttled
  // snapshots over the blob catalogue, doc_snapshots compaction under
  // the account-configurable policy, snapshot+tail read, and the
  // append-only/CHECK/unique refusals — all through the real writers
  // against real Postgres, so the §23 collab box flips on evidence.
  const [collabNode] = await db
    .insert(nodes)
    .values({
      ownerId: userId,
      workspaceId: workspace.id,
      kind: 'document',
      name: `collab-${suffix}`,
    })
    .returning({ id: nodes.id });
  if (!collabNode) throw new Error('collab node seed failed');
  const collabPayload = (label: string) =>
    JSON.stringify({ sourceText: `Collab ${label} ${suffix}` });
  const firstAppend = await db.transaction((tx) =>
    appendDocUpdate(tx, {
      nodeId: collabNode.id,
      workspaceId: workspace.id,
      actorId: userId,
      payload: collabPayload('one'),
    }),
  );
  check(
    'collab first save appends an update and records version 1',
    firstAppend.appended && firstAppend.versionNo === 1,
    `appended=${firstAppend.appended} version=${firstAppend.versionNo}`,
  );
  const dedupedAppend = await db.transaction((tx) =>
    appendDocUpdate(tx, {
      nodeId: collabNode.id,
      workspaceId: workspace.id,
      actorId: userId,
      payload: collabPayload('one'),
    }),
  );
  check(
    'collab unchanged save appends nothing (content-hash dedupe)',
    !dedupedAppend.appended && dedupedAppend.contentHash === firstAppend.contentHash,
  );
  const namedAppend = await db.transaction((tx) =>
    appendDocUpdate(tx, {
      nodeId: collabNode.id,
      workspaceId: workspace.id,
      actorId: userId,
      payload: collabPayload('two'),
      name: 'checkpoint',
    }),
  );
  check(
    'collab named save appends and always records the next version',
    namedAppend.appended && namedAppend.versionNo === 2,
    `appended=${namedAppend.appended} version=${namedAppend.versionNo}`,
  );
  const compaction = await db.transaction((tx) =>
    compactDocNode(tx, {
      nodeId: collabNode.id,
      workspaceId: workspace.id,
      actorId: userId,
      policy: resolveDocSnapshotPolicy({ 'database.docSnapshotUpdateThreshold': 2 }),
    }),
  );
  check(
    'collab compaction snapshots both updates at the configured threshold',
    compaction.compacted &&
      compaction.compactedUpdates === 2 &&
      compaction.updatesSinceSnapshot === 0 &&
      compaction.snapshotId !== null,
    `compacted=${compaction.compacted} upto=${compaction.uptoSeq}`,
  );
  const tailAppend = await db.transaction((tx) =>
    appendDocUpdate(tx, {
      nodeId: collabNode.id,
      workspaceId: workspace.id,
      actorId: userId,
      payload: collabPayload('three'),
    }),
  );
  check(
    'collab throttled save appends without a new version row',
    tailAppend.appended && tailAppend.versionNo === null,
  );
  const snapshotTail = await db.transaction((tx) =>
    loadDocSnapshotTail(tx, { nodeId: collabNode.id, tailLimit: 10 }),
  );
  check(
    'collab snapshot+tail read returns plaintext projection and one tail update',
    snapshotTail.snapshot?.plaintext === `Collab two ${suffix}` &&
      snapshotTail.snapshot?.compactedUpdates === 2 &&
      snapshotTail.tail.length === 1 &&
      snapshotTail.tail[0]?.payload === collabPayload('three') &&
      !snapshotTail.truncated,
    `plaintext=${snapshotTail.snapshot?.plaintext} tail=${snapshotTail.tail.length}`,
  );
  await refused('collab duplicate doc_versions version_no is refused', () =>
    db.insert(docVersions).values({
      nodeId: collabNode.id,
      workspaceId: workspace.id,
      versionNo: 2,
      blobSha: namedAppend.contentHash,
      createdBy: userId,
    }),
  );
  await refused('collab doc_updates non-sha256 content_hash is refused', () =>
    db.insert(docUpdates).values({
      nodeId: collabNode.id,
      workspaceId: workspace.id,
      update: Buffer.from(collabPayload('bad-hash')),
      contentHash: 'not-a-hash',
      actorId: userId,
    }),
  );
  await refused('collab doc_snapshots upto_seq below 1 is refused', () =>
    db.insert(docSnapshots).values({
      nodeId: collabNode.id,
      workspaceId: workspace.id,
      uptoSeq: 0,
      state: Buffer.from(collabPayload('zero')),
      contentHash: firstAppend.contentHash,
      createdBy: userId,
    }),
  );
  await refused('collab doc_updates rewrite is refused (append-only)', () =>
    db
      .update(docUpdates)
      .set({ contentHash: namedAppend.contentHash })
      .where(eq(docUpdates.nodeId, collabNode.id)),
  );
  await refused('collab doc_snapshots delete is refused (append-only)', () =>
    db.delete(docSnapshots).where(eq(docSnapshots.nodeId, collabNode.id)),
  );
  await refused('collab cross-workspace compaction is refused', () =>
    db.transaction((tx) =>
      compactDocNode(tx, {
        nodeId: collabNode.id,
        workspaceId: crypto.randomUUID(),
        actorId: userId,
        policy: resolveDocSnapshotPolicy(undefined),
        force: true,
      }),
    ),
  );
  // Audited purge of the collab fixture, then the node itself.
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.append_only_purge', 'on', true)`);
    await tx.delete(docSnapshots).where(eq(docSnapshots.nodeId, collabNode.id));
    await tx.delete(docVersions).where(eq(docVersions.nodeId, collabNode.id));
    await tx.delete(docUpdates).where(eq(docUpdates.nodeId, collabNode.id));
  });
  await db.delete(nodes).where(eq(nodes.id, collabNode.id));
  createdShas.push(firstAppend.contentHash, namedAppend.contentHash, tailAppend.contentHash);

  // --- Nodes backfill (33): existing doc types, idempotent -----------
  const [diagram] = await db
    .insert(diagrams)
    .values({ userId, name: 'Flow', code: 'graph TD; A-->B' })
    .returning();
  const [doc] = await db
    .insert(documentStates)
    .values({ userId, fileKey: `untitled:${suffix}`, title: 'Notes' })
    .returning();
  const [sheet] = await db
    .insert(sheetWorkbooks)
    .values({ userId, name: 'Budget', workbook: { sheets: [] } })
    .returning();
  if (!diagram || !doc || !sheet) throw new Error('document seed failed');

  const first = await backfillNodes(db);
  const second = await backfillNodes(db);
  check(
    'backfill inserts node rows for existing doc types',
    first.inserted >= 3,
    `${first.inserted}`,
  );
  check('backfill re-run inserts nothing', second.inserted === 0, `${second.inserted}`);
  const diagramNode = await db
    .select()
    .from(nodes)
    .where(eq(nodes.id, legacyNodeId(userId, 'diagram', diagram.id)));
  check(
    'diagram node carries owner, kind and name',
    diagramNode[0]?.ownerId === userId &&
      diagramNode[0]?.kind === 'diagram' &&
      diagramNode[0]?.name === 'Flow',
  );

  // --- Blob upload (35): versioning, dedup, audit, membership --------
  const bytes = new TextEncoder().encode(`hello blobs ${suffix}`);
  const upload1 = await uploadBlob(db, store, {
    userId,
    workspaceId: workspace.id,
    name: 'hello.txt',
    contentType: 'text/plain',
    bytes,
    expectedSha256: sha256Hex(bytes),
  });
  createdShas.push(upload1.sha256);
  check(
    'upload creates file node at version 1 and queues no derivative for text',
    upload1.versionNo === 1 &&
      upload1.sizeBytes === bytes.byteLength &&
      upload1.derivativeJobs.length === 0,
  );
  const upload2 = await uploadBlob(db, store, {
    userId,
    workspaceId: workspace.id,
    nodeId: upload1.nodeId,
    bytes,
  });
  check('re-upload dedups bytes and versions the node', upload2.deduped && upload2.versionNo === 2);
  check(
    'stored bytes round-trip digest-verified',
    new TextDecoder().decode(await store.get(upload1.sha256)) === `hello blobs ${suffix}`,
  );
  const auditRows = await db
    .select({ action: auditEvents.action })
    .from(auditEvents)
    .where(and(eq(auditEvents.userId, userId), eq(auditEvents.action, 'blob.uploaded')));
  const outboxRows = await db
    .select({ topic: outboxEvents.topic })
    .from(outboxEvents)
    .where(and(eq(outboxEvents.userId, userId), eq(outboxEvents.topic, 'blob.uploaded')));
  check(
    'upload audits + outboxes in the same transaction',
    auditRows.length === 2 && outboxRows.length === 2,
  );

  let forbidden = false;
  try {
    await uploadBlob(db, store, { userId: otherId, workspaceId: workspace.id, bytes });
  } catch {
    forbidden = true;
  }
  check('non-member upload is refused', forbidden);

  let mismatch = false;
  try {
    await uploadBlob(db, store, {
      userId,
      workspaceId: workspace.id,
      bytes,
      expectedSha256: '0'.repeat(64),
    });
  } catch {
    mismatch = true;
  }
  check('declared digest mismatch is refused before storing', mismatch);

  // --- Presigned multipart upload (row 27): initiate -> parts ->
  // complete verifies hash/size and commits version + outbox. The
  // fake object store assembles parts into the local store; the S3
  // wire shape is unit-tested in db-s3-blob-store.test.ts.
  const multipartBytes = new TextEncoder().encode(`multipart payload ${suffix} `.repeat(64));
  const multipartSha = sha256Hex(multipartBytes);
  createdShas.push(multipartSha);
  const partBytes = new Map<number, Uint8Array>();
  const multipartStore: BlobStore = {
    put: (b) => store.put(b),
    putFile: (path) => store.putFile(path),
    get: (sha) => store.get(sha),
    head: (sha) => store.head(sha),
    delete: (sha) => store.delete(sha),
    hashObject: (sha) => store.hashObject(sha),
    createMultipartUpload: async (sha) => ({
      uploadId: 'smoke-upload',
      sha256: sha,
      storageKey: blobStorageKey(sha),
    }),
    presignUploadPart: async (_sha, _uploadId, partNumber) => ({
      url: `https://bucket.invalid/part/${partNumber}`,
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
    }),
    completeMultipartUpload: async (_sha, _uploadId, parts) => {
      const assembled = Buffer.concat(
        parts.map((part) => Buffer.from(partBytes.get(part.partNumber) ?? new Uint8Array())),
      );
      await store.put(new Uint8Array(assembled));
    },
    abortMultipartUpload: async () => {},
  };
  const initiated = await initiateMultipartBlobUpload(db, multipartStore, {
    userId,
    workspaceId: workspace.id,
    name: 'multipart.txt',
    contentType: 'text/plain',
    sha256: multipartSha,
    sizeBytes: multipartBytes.byteLength,
    partSizeBytes: 5 * 1024 * 1024,
  });
  check(
    'multipart initiate mints one presigned part URL',
    !initiated.deduped && initiated.uploadId === 'smoke-upload' && initiated.parts.length === 1,
    JSON.stringify(initiated.parts.length),
  );
  partBytes.set(1, multipartBytes);
  const multipartDone = await completeMultipartBlobUpload(db, multipartStore, {
    userId,
    workspaceId: workspace.id,
    name: 'multipart.txt',
    contentType: 'text/plain',
    sha256: multipartSha,
    sizeBytes: multipartBytes.byteLength,
    uploadId: initiated.uploadId,
    parts: [{ partNumber: 1, etag: '"smoke-etag"' }],
  });
  check(
    'multipart complete verifies and versions the node',
    multipartDone.versionNo === 1 && multipartDone.sha256 === multipartSha,
  );
  const multipartOutbox = await db
    .select({ topic: outboxEvents.topic })
    .from(outboxEvents)
    .where(and(eq(outboxEvents.userId, userId), eq(outboxEvents.topic, 'blob.uploaded')));
  check(
    'multipart completion writes the blob.uploaded outbox event',
    multipartOutbox.length === 3,
    `${multipartOutbox.length}`,
  );
  const reinitiated = await initiateMultipartBlobUpload(db, multipartStore, {
    userId,
    workspaceId: workspace.id,
    sha256: multipartSha,
    sizeBytes: multipartBytes.byteLength,
  });
  check('multipart initiate dedupes an existing object', reinitiated.deduped);

  // --- Blob GC (37): orphan past grace goes, referenced stays --------
  const orphanBytes = new TextEncoder().encode(`orphan ${suffix}`);
  const orphan = await store.put(orphanBytes);
  createdShas.push(orphan.sha256);
  const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  await db.insert(blobs).values({
    sha256: orphan.sha256,
    sizeBytes: orphan.sizeBytes,
    storageKey: orphan.storageKey,
    createdAt: old,
  });
  // Age the referenced blob past grace too: reference must protect it.
  await db.update(blobs).set({ createdAt: old }).where(eq(blobs.sha256, upload1.sha256));
  const gc = await runBlobGc(db, store, { graceMs: 7 * 24 * 60 * 60 * 1000 });
  check(
    'GC deletes the orphan row and bytes',
    gc.deletedRows >= 1 && gc.deletedBytes >= 1,
    JSON.stringify(gc),
  );
  check('GC removes orphan bytes from the store', (await store.head(orphan.sha256)) === null);
  const referencedLeft = await db.select().from(blobs).where(eq(blobs.sha256, upload1.sha256));
  const versionsLeft = await db
    .select()
    .from(fileVersions)
    .where(eq(fileVersions.nodeId, upload1.nodeId));
  check(
    'referenced blob and versions survive GC',
    referencedLeft.length === 1 && versionsLeft.length === 2,
  );

  // --- Idempotency expiry sweep (39) ----------------------------------
  const now = new Date();
  await db.insert(idempotencyKeys).values([
    {
      workspaceId: personalId,
      actorId: userId,
      key: `expired-${suffix}`,
      requestHash: 'a'.repeat(64),
      status: 'completed',
      response: { ok: true },
      createdAt: new Date(now.getTime() - 48 * 60 * 60 * 1000),
      expiresAt: new Date(now.getTime() - 60_000),
    },
    {
      workspaceId: personalId,
      actorId: userId,
      key: `live-${suffix}`,
      requestHash: 'b'.repeat(64),
      status: 'completed',
      response: { ok: true },
      createdAt: now,
      expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
    },
  ]);
  const sweep = await sweepExpiredIdempotencyKeys(db, { now, batchSize: 1 });
  const keysLeft = await db
    .select({ key: idempotencyKeys.key })
    .from(idempotencyKeys)
    .where(eq(idempotencyKeys.actorId, userId));
  check(
    'sweep deletes expired keys in batches',
    sweep.deleted >= 1 && sweep.batches >= 1,
    JSON.stringify(sweep),
  );
  check(
    'live key survives the sweep',
    keysLeft.length === 1 && keysLeft[0]?.key === `live-${suffix}`,
  );

  // --- Chat seq (31): NOT NULL seq + counter allocation ----------------
  // seq is NOT NULL since migration 0037 (legacy NULL rows backfilled
  // there); every insert carries a seq allocated from last_seq.
  const [conversation] = await db
    .insert(conversations)
    .values({ userId, title: 'Legacy', kind: 'chat', lastSeq: 2, lastReadSeq: 2 })
    .returning();
  if (!conversation) throw new Error('conversation seed failed');
  await db.insert(agentMessages).values([
    {
      conversationId: conversation.id,
      senderId: userId,
      clientId: '01900000-0000-7000-8000-000000000001',
      seq: 1,
      role: 'user',
      parts: [{ type: 'text', text: 'one' }],
    },
    {
      conversationId: conversation.id,
      senderId: userId,
      seq: 2,
      role: 'assistant',
      parts: [{ type: 'text', text: 'two' }],
    },
  ]);
  const cursors = await db.transaction(async (tx) => {
    const ensured = await ensureAgentSeq(tx, conversation.id);
    const next = await allocateAgentSeq(tx, conversation.id);
    await tx.insert(agentMessages).values({
      conversationId: conversation.id,
      senderId: userId,
      seq: next,
      role: 'user',
      parts: [{ type: 'text', text: 'three' }],
    });
    return { ensured, next };
  });
  const messages = await db
    .select({ seq: agentMessages.seq })
    .from(agentMessages)
    .where(eq(agentMessages.conversationId, conversation.id));
  const seqs = messages.map((m) => m.seq).sort((a, b) => (a ?? 0) - (b ?? 0));
  check(
    'messages carry gapless seqs in order',
    JSON.stringify(seqs) === '[1,2,3]',
    JSON.stringify(seqs),
  );
  // Chat identity contract (§12): UUIDv7 PK + sender_id +
  // UNIQUE(sender_id, client_id) idempotent send, live on Postgres.
  const [seeded] = await db
    .select({ id: agentMessages.id, senderId: agentMessages.senderId })
    .from(agentMessages)
    .where(eq(agentMessages.conversationId, conversation.id))
    .orderBy(asc(agentMessages.seq))
    .limit(1);
  check(
    'chat message id is UUIDv7 and sender is the owner',
    seeded !== undefined &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(seeded.id) &&
      seeded.senderId === userId,
    JSON.stringify(seeded),
  );
  let duplicateRefused = false;
  try {
    await db.insert(agentMessages).values({
      conversationId: conversation.id,
      senderId: userId,
      clientId: '01900000-0000-7000-8000-000000000001',
      seq: 99,
      role: 'user',
      parts: [{ type: 'text', text: 'retry' }],
    });
  } catch {
    duplicateRefused = true;
  }
  check('duplicate (sender_id, client_id) send is refused by Postgres', duplicateRefused);
  check(
    'history counts as read, new seq continues the counter',
    cursors.ensured.lastSeq === 2 && cursors.ensured.lastReadSeq === 2 && cursors.next === 3,
  );

  // --- Seq ordering (database.md §13): equal timestamps, seq decides --
  const tieAt = new Date();
  await db
    .update(agentMessages)
    .set({ createdAt: tieAt })
    .where(eq(agentMessages.conversationId, conversation.id));
  const ordered = await db
    .select({ seq: agentMessages.seq, parts: agentMessages.parts })
    .from(agentMessages)
    .where(eq(agentMessages.conversationId, conversation.id))
    .orderBy(asc(agentMessages.seq));
  const orderedText = ordered.map((m) => (m.parts as Array<{ text?: string }>)[0]?.text ?? '');
  check(
    'messages with identical created_at order by seq',
    JSON.stringify(orderedText) === '["one","two","three"]',
    JSON.stringify(orderedText),
  );

  // --- JSONB-inside query (database.md §3/§20) ------------------------
  // Double-encode check against live Postgres: the payload is written
  // through Drizzle/node-postgres as an object and must be queryable
  // inside the JSONB with an object containment parameter (not a
  // pre-stringified one) and read back as an object, never a string.
  const [probe] = await db
    .insert(sheetWorkbooks)
    .values({
      userId,
      name: 'JSONB probe',
      workbook: { sheets: [], marker: suffix, nested: { title: `inside-${suffix}` } },
    })
    .returning();
  const contained = await db
    .select({ id: sheetWorkbooks.id })
    .from(sheetWorkbooks)
    .where(
      and(
        eq(sheetWorkbooks.userId, userId),
        sql`${sheetWorkbooks.workbook} @> ${{ marker: suffix }}::jsonb`,
      ),
    );
  const extracted = await db
    .select({ id: sheetWorkbooks.id })
    .from(sheetWorkbooks)
    .where(
      and(
        eq(sheetWorkbooks.userId, userId),
        sql`${sheetWorkbooks.workbook} ->> 'marker' = ${suffix}`,
        sql`${sheetWorkbooks.workbook} #>> '{nested,title}' = ${`inside-${suffix}`}`,
      ),
    );
  check(
    'jsonb containment (@>) with object param finds exactly the marked workbook',
    contained.length === 1 && contained[0]?.id === probe?.id,
    `${contained.length}`,
  );
  check(
    'jsonb extraction (->> and #>>) finds exactly the marked workbook',
    extracted.length === 1 && extracted[0]?.id === probe?.id,
    `${extracted.length}`,
  );
  check(
    'jsonb payload reads back single-encoded (object, not JSON string)',
    typeof probe?.workbook === 'object' &&
      (probe.workbook as { marker?: string }).marker === suffix,
  );

  // --- Promoted fields (database.md §3) -------------------------------
  // Playlist membership join rows + search projection, live.
  const [track] = await db
    .insert(musicTracks)
    .values({ userId, title: `Probe track ${suffix}` })
    .returning();
  const [playlist] = await db
    .insert(musicPlaylists)
    .values({ userId, name: 'Probe playlist', trackIds: [track?.id, track?.id] })
    .returning();
  if (!track || !playlist) throw new Error('playlist probe seed failed');
  const synced = await syncMusicPlaylistItems(db as never, playlist.id, playlist.trackIds);
  const memberRows = await db
    .select()
    .from(musicPlaylistItems)
    .where(eq(musicPlaylistItems.playlistId, playlist.id));
  check(
    'playlist membership promotes to one deduped join row with an order key',
    synced === 1 &&
      memberRows.length === 1 &&
      memberRows[0]?.trackId === track?.id &&
      memberRows[0]?.orderKey === 'i',
    `${synced}/${memberRows.length}`,
  );
  const arrayContained = await db
    .select({ id: musicPlaylists.id })
    .from(musicPlaylists)
    .where(
      and(
        eq(musicPlaylists.userId, userId),
        sql`${musicPlaylists.trackIds} @> ${JSON.stringify([track?.id])}::jsonb`,
      ),
    );
  check(
    'jsonb array containment (@>) finds the playlist by member id',
    arrayContained.length === 1 && arrayContained[0]?.id === playlist?.id,
    `${arrayContained.length}`,
  );
  await replaceSearchChunks(db as never, {
    userId,
    nodeId: legacyNodeId(userId, 'document', doc.id),
    title: 'Probe doc',
    body: `searchable plaintext ${suffix}`,
  });
  const hits = await searchProjection(db as never, userId, suffix);
  check(
    'search projection finds promoted document plaintext',
    hits.length === 1 && hits[0]?.kind === 'document',
    `${hits.length}`,
  );
  await replaceSearchChunks(db as never, {
    userId,
    nodeId: legacyNodeId(userId, 'document', doc.id),
    title: '',
    body: '',
  });
  // Hybrid RRF fusion (row 26): a semantic-only chunk (no lexical or
  // fuzzy match) fuses into the same ranked list via its embedding,
  // and the fixed-dimension CHECK refuses a short embedding.
  const probeEmbedding = Array.from({ length: SEARCH_EMBEDDING_DIMENSIONS }, (_, i) =>
    i === 3 ? 1 : 0,
  );
  const semanticNodeId = legacyNodeId(userId, 'document', doc.id);
  await replaceSearchChunks(db as never, {
    userId,
    nodeId: semanticNodeId,
    title: 'Unrelated heading',
    body: 'words that share nothing with the probe',
    embeddings: [probeEmbedding],
    embeddingModel: 'db-wiring-probe',
  });
  const hybridHits = await searchProjection(db as never, userId, suffix, {
    queryEmbedding: probeEmbedding,
    embeddingModel: 'db-wiring-probe',
  });
  const semanticHit = hybridHits.find((hit) => hit.nodeId === semanticNodeId);
  check(
    'hybrid RRF search fuses a semantic-only hit with cosine score',
    semanticHit !== undefined &&
      semanticHit.scores.semantic !== null &&
      semanticHit.scores.semantic > 0.99 &&
      semanticHit.scores.lexical === null,
    JSON.stringify(semanticHit?.scores ?? null),
  );
  let dimensionRefused = false;
  try {
    await db.execute(
      sql`insert into system.search_chunks (user_id, node_id, chunk_index, title, body, embedding, embedding_model)
          values (${userId}, ${semanticNodeId}, 99, 'x', 'y', array[1,2]::real[], 'db-wiring-probe')`,
    );
  } catch {
    dimensionRefused = true;
  }
  check('embedding dimension CHECK refuses a short vector', dimensionRefused);
  await replaceSearchChunks(db as never, {
    userId,
    nodeId: semanticNodeId,
    title: '',
    body: '',
  });

  // --- Outbox atomicity (database.md §20): rollback leaves no event ---
  const rollbackTopic = `db-wiring.rollback-${suffix}`;
  let rolledBack = false;
  try {
    await db.transaction(async (tx) => {
      await writeAuditAndOutbox(tx, {
        userId,
        actorType: 'system',
        action: rollbackTopic,
        topic: rollbackTopic,
        payload: { suffix },
      });
      throw new Error('force rollback');
    });
  } catch {
    rolledBack = true;
  }
  const rollbackAudit = await db
    .select({ id: auditEvents.id })
    .from(auditEvents)
    .where(eq(auditEvents.action, rollbackTopic));
  const rollbackOutbox = await db
    .select({ id: outboxEvents.id })
    .from(outboxEvents)
    .where(eq(outboxEvents.topic, rollbackTopic));
  check(
    'rolled-back transaction leaves no audit or outbox row',
    rolledBack && rollbackAudit.length === 0 && rollbackOutbox.length === 0,
    `audit=${rollbackAudit.length} outbox=${rollbackOutbox.length}`,
  );
  const commitTopic = `db-wiring.commit-${suffix}`;
  await db.transaction(async (tx) => {
    await writeAuditAndOutbox(tx, {
      userId,
      actorType: 'system',
      action: commitTopic,
      topic: commitTopic,
      payload: { suffix },
    });
  });
  const commitAudit = await db
    .select({ id: auditEvents.id })
    .from(auditEvents)
    .where(eq(auditEvents.action, commitTopic));
  const commitOutbox = await db
    .select({ id: outboxEvents.id })
    .from(outboxEvents)
    .where(eq(outboxEvents.topic, commitTopic));
  check(
    'committed transaction leaves exactly one audit and one outbox row',
    commitAudit.length === 1 && commitOutbox.length === 1,
    `audit=${commitAudit.length} outbox=${commitOutbox.length}`,
  );

  // --- Concurrent edit (database.md §20): stale base conflicts --------
  const [beforeEdit] = await db
    .select({ updatedAt: diagrams.updatedAt })
    .from(diagrams)
    .where(eq(diagrams.id, diagram.id));
  if (!beforeEdit) throw new Error('diagram re-read failed');
  const staleBase = beforeEdit.updatedAt.toISOString();
  const [afterEdit] = await db
    .update(diagrams)
    .set({
      name: 'Flow v2',
      updatedAt: new Date(beforeEdit.updatedAt.getTime() + 60_000),
    })
    .where(eq(diagrams.id, diagram.id))
    .returning({ updatedAt: diagrams.updatedAt });
  if (!afterEdit) throw new Error('diagram concurrent edit failed');
  let conflictCode = '';
  try {
    assertWriteBaseCurrent(staleBase, afterEdit.updatedAt);
  } catch (error) {
    conflictCode = (error as { code?: string }).code ?? '';
  }
  check('stale write base is refused with CONFLICT', conflictCode === 'CONFLICT', conflictCode);
  let freshAccepted = true;
  try {
    assertWriteBaseCurrent(afterEdit.updatedAt.toISOString(), afterEdit.updatedAt);
    assertWriteBaseCurrent(undefined, afterEdit.updatedAt);
  } catch {
    freshAccepted = false;
  }
  check('fresh and omitted write bases are accepted', freshAccepted);

  // --- Settings/layouts named rows (§1, migration 0068) -------------
  // Per-key settings: a whole-object save diffs to per-key rows,
  // unchanged keys keep their version, the sentinel aggregate moves
  // once per effective save, a stale baseVersion returns the stored
  // record as conflict data (no throw, no write), and an identical
  // re-save writes nothing even on a stale base. Workspace defaults resolve
  // under own keys. Named layouts: several rows per account, name
  // unique case-insensitively, version 0 refused by CHECK.
  const settingsV1 = await writeUserSettings(db as never, userId, {
    'smoke.version': 1,
    'smoke.keep': 'a',
  });
  const settingsV2 = await writeUserSettings(
    db as never,
    userId,
    { 'smoke.version': 2, 'smoke.keep': 'a' },
    { baseVersion: settingsV1.version },
  );
  const keyRows = await db
    .select({ key: userSettings.key, version: userSettings.version })
    .from(userSettings)
    .where(eq(userSettings.userId, userId));
  const keepRow = keyRows.find((row) => row.key === 'smoke.keep');
  const changedRow = keyRows.find((row) => row.key === 'smoke.version');
  const staleSettings = await writeUserSettings(
    db as never,
    userId,
    { 'smoke.version': 99 },
    { baseVersion: 1 },
  );
  const settingsIdempotent = await writeUserSettings(
    db as never,
    userId,
    {
      'smoke.version': 2,
      'smoke.keep': 'a',
    },
    { baseVersion: 1 },
  );
  const assembled = await readUserSettings(db as never, userId);
  check(
    'per-key settings diff: changed key bumps, unchanged keeps version, stale base returns conflict data',
    settingsV1.version === 1 &&
      settingsV2.version === 2 &&
      changedRow?.version === 2 &&
      keepRow?.version === 1 &&
      staleSettings.conflict?.data['smoke.version'] === 2 &&
      staleSettings.conflict?.data['smoke.keep'] === 'a' &&
      staleSettings.conflict?.version === 2 &&
      staleSettings.version === 2 &&
      settingsIdempotent.version === 2 &&
      settingsIdempotent.conflict === null &&
      assembled?.data['smoke.version'] === 2,
    `v1=${settingsV1.version} v2=${settingsV2.version} changed=${changedRow?.version} keep=${keepRow?.version} staleConflictVersion=${staleSettings.conflict?.version}`,
  );
  const workspaceDefaults = await writeWorkspaceSettings(db as never, workspace.id, userId, {
    'smoke.keep': 'workspace',
    'smoke.only': true,
  });
  const staleWorkspaceDefaults = await writeWorkspaceSettings(
    db as never,
    workspace.id,
    userId,
    { 'smoke.keep': 'stale-writer' },
    { baseVersion: 99 },
  );
  const readDefaults = await readWorkspaceSettings(db as never, workspace.id);
  check(
    'workspace_settings defaults store per-key rows for the workspace',
    workspaceDefaults.version === 1 &&
      workspaceDefaults.conflict === null &&
      staleWorkspaceDefaults.conflict?.data['smoke.keep'] === 'workspace' &&
      staleWorkspaceDefaults.conflict?.version === 1 &&
      readDefaults?.data['smoke.only'] === true &&
      readDefaults?.data['smoke.keep'] === 'workspace',
    `version=${workspaceDefaults.version} staleConflictVersion=${staleWorkspaceDefaults.conflict?.version}`,
  );
  await db.delete(workspaceSettings).where(eq(workspaceSettings.workspaceId, workspace.id));

  const [layoutV1] = await db
    .insert(layouts)
    .values({ userId, workspaceId: workspace.id, name: 'Default', state: { smoke: 1 } })
    .returning({ id: layouts.id, version: layouts.version });
  const [namedLayout] = await db
    .insert(layouts)
    .values({ userId, workspaceId: workspace.id, name: 'Focus', state: { smoke: 'focus' } })
    .returning({ id: layouts.id });
  let duplicateNameRefused = false;
  try {
    await db
      .insert(layouts)
      .values({ userId, workspaceId: workspace.id, name: 'focus', state: { smoke: 3 } });
  } catch {
    duplicateNameRefused = true;
  }
  const [layoutV2] = await db
    .update(layouts)
    .set({ state: { smoke: 2 }, version: sql`${layouts.version} + 1` })
    .where(eq(layouts.id, layoutV1?.id ?? ''))
    .returning({ version: layouts.version });
  let zeroVersionRefused = false;
  try {
    await db
      .update(layouts)
      .set({ version: 0 })
      .where(eq(layouts.id, layoutV1?.id ?? ''));
  } catch {
    zeroVersionRefused = true;
  }
  check(
    'named layouts: Default + Focus coexist, duplicate name and version 0 refused',
    layoutV1?.version === 1 &&
      Boolean(namedLayout?.id) &&
      duplicateNameRefused &&
      layoutV2?.version === 2 &&
      zeroVersionRefused,
    `v1=${layoutV1?.version} v2=${layoutV2?.version} dup=${duplicateNameRefused} zero=${zeroVersionRefused}`,
  );

  // Transform proof: old blob shape in a scratch schema explodes to
  // per-key rows (sentinel carries the blob version) and the layout
  // blob becomes the Default named row with a UUIDv7 id.
  const scratch = `settings_rows_${suffix.replaceAll('-', '_')}`;
  const transformClient = new Client({ connectionString: process.env.DATABASE_URL });
  await transformClient.connect();
  try {
    await transformClient.query(`create schema "${scratch}"`);
    await transformClient.query(
      `create table "${scratch}".user_settings (user_id text primary key references auth."user"(id) on delete cascade, data jsonb not null, schema_version integer not null default 1, version integer not null default 1, updated_at timestamptz not null default now())`,
    );
    await transformClient.query(
      `create table "${scratch}".layouts (user_id text primary key references auth."user"(id) on delete cascade, workspace_id uuid not null references app.workspaces(id) on delete cascade, data jsonb not null, schema_version integer not null default 1, version integer not null default 1, updated_at timestamptz not null default now(), constraint layouts_data_size_cap check (pg_column_size(data) <= 4194304))`,
    );
    await transformClient.query(
      `insert into "${scratch}".user_settings (user_id, data, version) values ($1, '{"general.language":"cs","smoke.n":3}', 5)`,
      [userId],
    );
    await transformClient.query(
      `insert into "${scratch}".layouts (user_id, workspace_id, data, version) values ($1, $2, '{"dock":true}', 4)`,
      [userId, workspace.id],
    );
    await transformClient.query(`set search_path to "${scratch}", public`);
    await transformClient.query(
      SETTINGS_LAYOUTS_TRANSFORM_SQL.replaceAll('--> statement-breakpoint', ''),
    );
    const exploded = await transformClient.query(
      `select key, value, version from "${scratch}".user_settings order by key`,
    );
    const named = await transformClient.query(
      `select name, state, version, id::text as id from "${scratch}".layouts`,
    );
    const sentinel = exploded.rows.find(
      (row: { key: string }) => row.key === '__dockflow.settingsVersion',
    );
    check(
      '0057 transform explodes settings blob and names the Default layout',
      exploded.rows.length === 3 &&
        sentinel?.version === 5 &&
        named.rows[0]?.name === 'Default' &&
        named.rows[0]?.version === 4 &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-7/.test(named.rows[0]?.id ?? ''),
      `rows=${exploded.rows.length} sentinel=${sentinel?.version} layout=${named.rows[0]?.name}/${named.rows[0]?.version}`,
    );
  } finally {
    await transformClient.query(`drop schema if exists "${scratch}" cascade`).catch(() => {});
    await transformClient.end();
  }

  // --- Folder tree (database.md §1): recursive CTE + cycle guard -----
  const treeRootId = crypto.randomUUID();
  const treeChildId = crypto.randomUUID();
  const treeLeafId = crypto.randomUUID();
  const foreignNodeId = crypto.randomUUID();
  await db.insert(nodes).values([
    {
      id: treeRootId,
      ownerId: userId,
      workspaceId: workspace.id,
      kind: 'folder',
      name: `TreeRoot-${suffix}`,
    },
    {
      id: treeChildId,
      ownerId: userId,
      workspaceId: workspace.id,
      parentId: treeRootId,
      kind: 'folder',
      name: `TreeChild-${suffix}`,
    },
    {
      id: treeLeafId,
      ownerId: userId,
      workspaceId: workspace.id,
      parentId: treeChildId,
      kind: 'document',
      name: `TreeLeaf-${suffix}`,
    },
    {
      id: foreignNodeId,
      ownerId: otherId,
      kind: 'folder',
      name: `TreeForeign-${suffix}`,
    },
  ]);
  const subtree = await listNodeSubtree(db, { ownerId: userId, rootId: treeRootId });
  check(
    'subtree CTE returns root, child, leaf at depths 0/1/2',
    subtree.map((row) => `${row.id}:${row.depth}`).join(',') ===
      `${treeRootId}:0,${treeChildId}:1,${treeLeafId}:2`,
    subtree.map((row) => `${row.name}@${row.depth}`).join(','),
  );
  const ancestors = await listNodeAncestors(db, { ownerId: userId, nodeId: treeLeafId });
  check(
    'ancestor CTE walks leaf up to the root',
    ancestors.map((row) => row.id).join(',') === `${treeLeafId},${treeChildId},${treeRootId}`,
  );
  const cycleMove = await moveNode(db, {
    ownerId: userId,
    nodeId: treeRootId,
    newParentId: treeLeafId,
  });
  const [rootAfterCycle] = await db
    .select({ parentId: nodes.parentId })
    .from(nodes)
    .where(eq(nodes.id, treeRootId));
  check(
    'moving a folder under its own descendant is refused as a cycle',
    cycleMove.moved === false && cycleMove.reason === 'cycle' && rootAfterCycle?.parentId === null,
  );
  const foreignMove = await moveNode(db, {
    ownerId: userId,
    nodeId: treeLeafId,
    newParentId: foreignNodeId,
  });
  check(
    'moving under a foreign node reads as parent-not-found',
    foreignMove.moved === false && foreignMove.reason === 'parent-not-found',
  );
  const leafMove = await moveNode(db, { ownerId: userId, nodeId: treeLeafId, newParentId: null });
  const subtreeAfterMove = await listNodeSubtree(db, { ownerId: userId, rootId: treeRootId });
  check(
    'moving the leaf to the root reparents it and bumps its version',
    leafMove.moved === true &&
      leafMove.version === 2 &&
      subtreeAfterMove.map((row) => row.id).join(',') === `${treeRootId},${treeChildId}`,
  );
  // --- Unique live sibling names (database.md §1/§11, 0039) -------
  const siblingBase = `Sibling-${suffix}`;
  const [siblingRoot] = await db
    .insert(nodes)
    .values({ ownerId: userId, workspaceId: workspace.id, kind: 'document', name: siblingBase })
    .returning({ id: nodes.id });
  let duplicateCode = '';
  try {
    await db.insert(nodes).values({
      ownerId: userId,
      workspaceId: workspace.id,
      kind: 'document',
      name: siblingBase.toLowerCase(),
    });
  } catch (error) {
    duplicateCode =
      (error as { code?: string }).code ??
      (error as { cause?: { code?: string } }).cause?.code ??
      '';
  }
  check(
    'duplicate live root sibling name refused by the partial unique index',
    duplicateCode === '23505',
    duplicateCode,
  );
  const [trashedTwin] = await db
    .insert(nodes)
    .values({
      ownerId: userId,
      workspaceId: workspace.id,
      kind: 'document',
      name: siblingBase,
      deletedAt: new Date(),
    })
    .returning({ id: nodes.id });
  check('trashed twin keeps the reused name storable', Boolean(trashedTwin?.id));
  const restoreConflict = trashedTwin
    ? await restoreNode(db, { ownerId: userId, nodeId: trashedTwin.id })
    : null;
  check(
    'restore over a live sibling is a named name-conflict',
    restoreConflict?.restored === false &&
      restoreConflict.reason === 'name-conflict' &&
      restoreConflict.conflictId === siblingRoot?.id,
  );
  const syncName = `SyncDup-${suffix}`;
  const syncFirstId = await syncNodeIdentity(db, {
    ownerId: userId,
    kind: 'diagram',
    sourceId: 910001,
    name: syncName,
    workspaceId: workspace.id,
  });
  const syncSecondId = await syncNodeIdentity(db, {
    ownerId: userId,
    kind: 'diagram',
    sourceId: 910002,
    name: syncName,
    workspaceId: workspace.id,
  });
  await syncNodeIdentity(db, {
    ownerId: userId,
    kind: 'diagram',
    sourceId: 910002,
    name: syncName,
    workspaceId: workspace.id,
  });
  const syncRows = await db
    .select({ id: nodes.id, name: nodes.name })
    .from(nodes)
    .where(eq(nodes.ownerId, userId));
  const syncNames = new Map(syncRows.map((row) => [row.id, row.name]));
  check(
    'writer sync allocates suffixed sibling names and re-sync is stable',
    syncNames.get(syncFirstId) === syncName && syncNames.get(syncSecondId) === `${syncName} (2)`,
    `${syncNames.get(syncFirstId)} / ${syncNames.get(syncSecondId)}`,
  );
  const [moveDest] = await db
    .insert(nodes)
    .values({
      ownerId: userId,
      workspaceId: workspace.id,
      kind: 'folder',
      name: `MoveDest-${suffix}`,
    })
    .returning({ id: nodes.id });
  if (!moveDest) throw new Error('move destination seed failed');
  await db.insert(nodes).values({
    ownerId: userId,
    workspaceId: workspace.id,
    parentId: moveDest.id,
    kind: 'document',
    name: siblingBase,
  });
  const conflictMove = siblingRoot
    ? await moveNode(db, { ownerId: userId, nodeId: siblingRoot.id, newParentId: moveDest.id })
    : null;
  check(
    'move into a folder holding the same live name is a named name-conflict',
    conflictMove?.moved === false && conflictMove.reason === 'name-conflict',
  );

  // --- Search projection shape (database.md §1/§23): node FK, trgm --
  // search_chunks carries node_id NOT NULL FK (cascade on purge,
  // row 13: no polymorphic entity key), the pg_trgm title index
  // and the generated weighted tsvector.
  const [searchNode] = await db
    .insert(nodes)
    .values({ ownerId: userId, workspaceId: workspace.id, kind: 'document', name: 'Searchable' })
    .returning();
  if (!searchNode) throw new Error('search node seed failed');
  await db.insert(searchChunks).values([
    {
      userId,
      workspaceId: workspace.id,
      nodeId: searchNode.id,
      chunkIndex: 0,
      title: 'quixotic title',
      body: 'plain body words',
    },
    {
      userId,
      workspaceId: workspace.id,
      nodeId: legacyNodeId(userId, 'document', doc.id),
      chunkIndex: 0,
      title: 'plain heading',
      body: 'quixotic body words',
    },
  ]);
  const ranked = await db.execute<{ node_id: string; rank: number }>(sql`
    select node_id, ts_rank(search_vector, plainto_tsquery('simple', 'quixotic')) as rank
      from search_chunks
     where user_id = ${userId}
       and search_vector @@ plainto_tsquery('simple', 'quixotic')
     order by rank desc`);
  check(
    'search weighted tsvector ranks title (A) above body (B)',
    ranked.rows.length === 2 && ranked.rows[0]?.node_id === searchNode.id,
    ranked.rows.map((row) => `${row.node_id}:${row.rank}`).join(','),
  );
  const trgm = await db.execute<{ indexname: string }>(sql`
    select indexname from pg_indexes
     where tablename = 'search_chunks' and indexdef like '%gin_trgm_ops%'`);
  check('search pg_trgm title index exists', trgm.rows.length === 1, trgm.rows[0]?.indexname);
  await refused('search chunk with unknown node_id is refused by the FK', () =>
    db.insert(searchChunks).values({
      userId,
      workspaceId: workspace.id,
      nodeId: '01900000-0000-7000-8000-000000000000',
      chunkIndex: 0,
      title: 'ghost',
      body: 'ghost body',
    }),
  );
  await db.delete(nodes).where(eq(nodes.id, searchNode.id));
  const cascaded = await db
    .select({ id: searchChunks.id })
    .from(searchChunks)
    .where(eq(searchChunks.nodeId, searchNode.id));
  check('purging a node cascades its search chunks', cascaded.length === 0);

  // --- Search permission filtering + soft-delete purge (§20) --------
  // The body chunk above is still indexed for userId; the same query
  // scoped to another user must return nothing (permission filter is
  // the user/workspace scope on every search read).
  const foreignHits = await db.execute<{ n: number }>(sql`
    select count(*)::int as n from search_chunks
     where user_id = ${otherId}
       and search_vector @@ plainto_tsquery('simple', 'quixotic')`);
  check(
    'search scoped to another user returns no chunks',
    foreignHits.rows[0]?.n === 0,
    `${foreignHits.rows[0]?.n}`,
  );
  const [trashNode] = await db
    .insert(nodes)
    .values({ ownerId: userId, workspaceId: workspace.id, kind: 'document', name: 'TrashMe' })
    .returning();
  if (!trashNode) throw new Error('trash node seed failed');
  await db.insert(searchChunks).values({
    userId,
    workspaceId: workspace.id,
    nodeId: trashNode.id,
    chunkIndex: 0,
    title: 'trashme chunk',
    body: 'trashme body',
  });
  await db.update(nodes).set({ deletedAt: new Date() }).where(eq(nodes.id, trashNode.id));
  const liveAfterTrash = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(and(eq(nodes.id, trashNode.id), isNull(nodes.deletedAt)));
  const trashedRow = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(eq(nodes.id, trashNode.id));
  check(
    'soft-deleted node leaves live reads but stays restorable',
    liveAfterTrash.length === 0 && trashedRow.length === 1,
  );
  await db.update(nodes).set({ deletedAt: null }).where(eq(nodes.id, trashNode.id));
  const restored = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(and(eq(nodes.id, trashNode.id), isNull(nodes.deletedAt)));
  check('restored node returns to live reads', restored.length === 1);
  await db.delete(nodes).where(eq(nodes.id, trashNode.id));
  const purgeChunks = await db
    .select({ id: searchChunks.id })
    .from(searchChunks)
    .where(eq(searchChunks.nodeId, trashNode.id));
  check('purge after trash removes node and its search chunks', purgeChunks.length === 0);

  // --- LISTEN/NOTIFY wake-up + cursor catch-up (§22) ----------------
  // Dedicated direct connection LISTENs; the outbox writer pokes in
  // its transaction (topic only, <8KB guard), a rolled-back write
  // pokes nobody, and listOutboxAfter catches up by id cursor.
  const listener = new Client({ connectionString: process.env.DATABASE_URL });
  await listener.connect();
  try {
    const pokes: string[] = [];
    listener.on('notification', (msg) => {
      if (msg.channel === 'dockflow_outbox') pokes.push(msg.payload ?? '');
    });
    await listener.query('listen dockflow_outbox');
    const pokeTopic = `db-wiring.poke-${suffix}`;
    await db.transaction(async (tx) => {
      await writeAuditAndOutbox(tx, {
        userId,
        actorType: 'system',
        action: pokeTopic,
        topic: pokeTopic,
        payload: { suffix },
      });
    });
    const deadline = Date.now() + 5000;
    while (!pokes.includes(pokeTopic) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    check(
      'committed outbox write pokes LISTEN with the topic only',
      pokes.includes(pokeTopic) && pokes.every((poke) => poke.length < 8000),
      pokes.join(','),
    );
    const [pokeRow] = await db
      .select({ id: outboxEvents.id })
      .from(outboxEvents)
      .where(eq(outboxEvents.topic, pokeTopic));
    if (!pokeRow) throw new Error('poke outbox row missing');
    const caughtUp = await listOutboxAfter(db, { afterId: pokeRow.id - 1, limit: 1, userId });
    check(
      'cursor catch-up returns the poked event by id keyset',
      caughtUp.events[0]?.id === pokeRow.id && caughtUp.nextCursor === pokeRow.id,
      `${caughtUp.events[0]?.id}/${caughtUp.nextCursor}`,
    );
    const drained = await listOutboxAfter(db, { afterId: pokeRow.id, limit: 100, userId });
    check(
      'cursor past the last event is caught up (null nextCursor)',
      drained.events.every((event) => event.id > pokeRow.id) && drained.nextCursor === null,
    );
  } finally {
    await listener.end().catch(() => undefined);
  }

  // --- Constraint suite (§20): partial-unique restore conflict -----
  // One live personal workspace per owner is a partial unique index
  // (kind='personal' and deleted_at is null): trashing frees the
  // slot, a second personal takes it, and restoring the first must
  // be refused by Postgres instead of leaving two live personals.
  const restoreOwnerId = `dbwiring-restore-${suffix}`;
  await db.insert(user).values({
    id: restoreOwnerId,
    name: 'DB Restore',
    email: `${restoreOwnerId}@test.invalid`,
    emailVerified: true,
  });
  const [personalA] = await db
    .insert(workspaces)
    .values({
      ownerId: restoreOwnerId,
      name: 'Personal A',
      slug: `personal-a-${suffix}`,
      kind: 'personal',
    })
    .returning();
  if (!personalA) throw new Error('personal workspace seed failed');
  await db.update(workspaces).set({ deletedAt: new Date() }).where(eq(workspaces.id, personalA.id));
  const [personalB] = await db
    .insert(workspaces)
    .values({
      ownerId: restoreOwnerId,
      name: 'Personal B',
      slug: `personal-b-${suffix}`,
      kind: 'personal',
    })
    .returning();
  if (!personalB) throw new Error('replacement personal workspace seed failed');
  await refused('restoring a trashed personal workspace over a live one is refused', () =>
    db.update(workspaces).set({ deletedAt: null }).where(eq(workspaces.id, personalA.id)),
  );
  const livePersonals = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(
      and(
        eq(workspaces.ownerId, restoreOwnerId),
        eq(workspaces.kind, 'personal'),
        isNull(workspaces.deletedAt),
      ),
    );
  check(
    'exactly one live personal workspace survives the refused restore',
    livePersonals.length === 1 && livePersonals[0]?.id === personalB.id,
  );
  await db.delete(workspaces).where(eq(workspaces.id, personalA.id));
  await db.delete(workspaces).where(eq(workspaces.id, personalB.id));
  await db.delete(user).where(eq(user.id, restoreOwnerId));

  // --- Query-plan assertions (§20): hot paths stay indexed ----------
  // Seed decoy volume across 40 owners so the planner has a real
  // choice, ANALYZE, then EXPLAIN the four hot reads exactly as the
  // server issues them (folder list, chat history keyset page,
  // conversation sidebar, ranked search). Each must come back as an
  // index scan with no sequential scan on its table; each read is a
  // single statement returning one page, so there is no N+1 shape
  // to regress into. This smoke runs in verify's build shard, so a
  // dropped index or a predicate change that defeats one fails CI.
  const decoyPrefix = `plan-${suffix}-`;
  await db.execute(sql`
    insert into "user" (id, name, email, email_verified)
    select ${decoyPrefix} || g, 'Plan decoy', ${decoyPrefix} || g || '@test.invalid', true
      from generate_series(1, 40) g`);
  const [planFolder] = await db
    .insert(nodes)
    .values({ ownerId: userId, workspaceId: workspace.id, kind: 'folder', name: 'PlanFolder' })
    .returning();
  if (!planFolder) throw new Error('plan folder seed failed');
  await db.execute(sql`
    insert into nodes (id, owner_id, workspace_id, parent_id, kind, name, updated_at)
    select md5(${suffix} || '-node-' || g)::uuid,
           case when g <= 100 then ${userId} else ${decoyPrefix} || (1 + g % 40) end,
           ${workspace.id}::uuid,
           case when g <= 100 then ${planFolder.id}::uuid else null end,
           'document', 'plan-node-' || g, now() - (g || ' seconds')::interval
      from generate_series(1, 30000) g`);
  await db.execute(sql`
    with convs as (
      insert into conversations (user_id, workspace_id, title, kind, updated_at)
      select case when g <= 100 then ${userId} else ${decoyPrefix} || (1 + g % 40) end,
             ${workspace.id}::uuid, 'plan-conv-' || g, 'chat',
             now() - (g || ' seconds')::interval
        from generate_series(1, 20000) g
      returning id, user_id
    )
    insert into chat_messages (id, conversation_id, sender_id, seq, role, parts)
    select md5(${suffix} || '-msg-' || id || '-' || s)::uuid, id, user_id, s, 'user',
           '[{"type":"text","text":"plan"}]'::jsonb
      from convs cross join generate_series(1, 2) s`);
  await db.execute(sql`
    insert into chat_messages (id, conversation_id, sender_id, seq, role, parts)
    select md5(${suffix} || '-hot-msg-' || g)::uuid, ${conversation.id}, ${userId},
           1000 + g, 'user', '[{"type":"text","text":"plan"}]'::jsonb
      from generate_series(1, 2000) g`);
  await db.execute(sql`
    insert into search_chunks (user_id, workspace_id, node_id, chunk_index, title, body)
    select case when g <= 5 then ${userId} else ${decoyPrefix} || (1 + g % 40) end,
           ${workspace.id}::uuid, md5(${suffix} || '-node-' || g)::uuid, 0,
           'plan chunk ' || g,
           case when g <= 5 then 'planprobe rare term' else 'ordinary filler words' end
      from generate_series(1, 30000) g`);
  await db.execute(sql`analyze nodes, conversations, chat_messages, search_chunks`);

  type PlanNode = {
    'Node Type': string;
    'Relation Name'?: string;
    'Index Name'?: string;
    Plans?: PlanNode[];
  };
  const flattenPlan = (node: PlanNode, out: PlanNode[] = []): PlanNode[] => {
    out.push(node);
    for (const child of node.Plans ?? []) flattenPlan(child, out);
    return out;
  };
  const explainIndexed = async (name: string, relation: string, query: ReturnType<typeof sql>) => {
    const result = await db.execute<{ 'QUERY PLAN': Array<{ Plan: PlanNode }> }>(
      sql`explain (format json) ${query}`,
    );
    const plan = result.rows[0]?.['QUERY PLAN']?.[0]?.Plan;
    const flat = plan ? flattenPlan(plan) : [];
    const seqScan = flat.some(
      (node) => node['Node Type'] === 'Seq Scan' && node['Relation Name'] === relation,
    );
    const indexes = flat
      .filter((node) => node['Node Type'].includes('Index Scan'))
      .map((node) => node['Index Name'] ?? node['Node Type']);
    check(name, !seqScan && indexes.length > 0, indexes.join(',') || 'no index scan');
  };
  await explainIndexed(
    'folder list plan is an index scan, no seq scan on nodes',
    'nodes',
    sql`select id, name, updated_at from nodes
         where owner_id = ${userId} and parent_id = ${planFolder.id}::uuid
           and deleted_at is null
         order by updated_at desc limit 50`,
  );
  await explainIndexed(
    'chat history keyset page plan is an index scan, no seq scan on chat_messages',
    'chat_messages',
    sql`select id, seq, role, parts from chat_messages
         where conversation_id = ${conversation.id} and seq < 3000
         order by seq desc limit 50`,
  );
  await explainIndexed(
    'conversation sidebar plan is an index scan, no seq scan on conversations',
    'conversations',
    sql`select id, title, updated_at from conversations
         where user_id = ${userId} and deleted_at is null
         order by updated_at desc, id desc limit 50`,
  );
  await explainIndexed(
    'ranked search plan is an index scan, no seq scan on search_chunks',
    'search_chunks',
    sql`select node_id,
               ts_rank(search_vector, websearch_to_tsquery('simple', 'planprobe')) as rank
          from search_chunks
         where user_id = ${userId}
           and search_vector @@ websearch_to_tsquery('simple', 'planprobe')
         order by rank desc limit 20`,
  );
  // EXPLAIN ANALYZE on the same seeded volume (§6): the executed
  // plan carries actual rows/time and stays an index scan.
  const explainAnalyze = async (name: string, relation: string, query: ReturnType<typeof sql>) => {
    const result = await db.execute<{ 'QUERY PLAN': Array<Record<string, unknown>> }>(
      sql`explain (analyze, format json) ${query}`,
    );
    const entry = result.rows[0]?.['QUERY PLAN']?.[0];
    const plan = entry?.Plan as PlanNode & { 'Actual Rows'?: number };
    const flat = plan ? flattenPlan(plan) : [];
    const seqScan = flat.some(
      (node) => node['Node Type'] === 'Seq Scan' && node['Relation Name'] === relation,
    );
    const indexes = flat
      .filter((node) => node['Node Type'].includes('Index Scan'))
      .map((node) => node['Index Name'] ?? node['Node Type']);
    check(
      name,
      !seqScan && indexes.length > 0 && typeof plan?.['Actual Rows'] === 'number',
      `${indexes.join(',')} actualRows=${plan?.['Actual Rows']} ` +
        `execMs=${Number(entry?.['Execution Time'] ?? 0).toFixed(2)}`,
    );
  };
  await explainAnalyze(
    'folder list EXPLAIN ANALYZE is an executed index scan on seeded volume',
    'nodes',
    sql`select id, name, updated_at from nodes
         where owner_id = ${userId} and parent_id = ${planFolder.id}::uuid
           and deleted_at is null
         order by updated_at desc limit 50`,
  );
  await explainAnalyze(
    'conversation sidebar EXPLAIN ANALYZE is an executed index scan on seeded volume',
    'conversations',
    sql`select id, title, updated_at from conversations
         where user_id = ${userId} and deleted_at is null
         order by updated_at desc, id desc limit 50`,
  );
  await db.transaction(async (tx) => {
    await tx.execute(sql`set local statement_timeout = 0`);
    await tx.execute(sql`delete from "user" where id like ${`${decoyPrefix}%`}`);
  });

  // --- Index audit (§6): redundant/unused/extension verdicts -------
  // Scratch table with a prefix-redundant index, a cold index and a
  // sole-FK-support index; the audit must flag exactly the prefix,
  // watch-or-drop the cold one by stats window, exempt the FK one,
  // and find zero redundant indexes in the real schema.
  await db.execute(sql`drop table if exists index_audit_probe`);
  await db.execute(sql`
    create table index_audit_probe (
      id bigint generated always as identity primary key,
      user_id text not null,
      file_key text not null,
      node_id uuid references nodes(id) on delete cascade,
      created_at timestamptz not null default now()
    )`);
  await db.execute(sql`create index index_audit_probe_user_idx on index_audit_probe (user_id)`);
  await db.execute(
    sql`create unique index index_audit_probe_user_file_idx on index_audit_probe (user_id, file_key)`,
  );
  await db.execute(sql`create index index_audit_probe_node_idx on index_audit_probe (node_id)`);
  await db.execute(sql`create index index_audit_probe_cold_idx on index_audit_probe (created_at)`);
  const indexAudit = await collectIndexAudit({
    query: async (text) => {
      const result = await db.execute(sql.raw(text));
      return { rows: result.rows as Array<Record<string, unknown>> };
    },
  });
  check(
    'index audit flags the scratch prefix index as the only redundant index',
    indexAudit.redundant.length === 1 &&
      indexAudit.redundant[0]?.name === 'index_audit_probe_user_idx' &&
      indexAudit.redundant[0]?.coveredBy === 'index_audit_probe_user_file_idx' &&
      indexAudit.redundant[0]?.kind === 'prefix',
    indexAudit.redundant.map((verdict) => verdict.name).join(',') || 'none',
  );
  const coldVerdict = indexAudit.unused.find(
    (verdict) => verdict.name === 'index_audit_probe_cold_idx',
  );
  check(
    'index audit names the cold index with its stats-window verdict',
    coldVerdict !== undefined && coldVerdict.reason.length > 0,
    coldVerdict ? `${coldVerdict.status}: ${coldVerdict.reason}` : 'missing',
  );
  check(
    'index audit exempts sole FK support and reports pg_trgm in use',
    indexAudit.unused.every((verdict) => verdict.name !== 'index_audit_probe_node_idx') &&
      indexAudit.extensions.find((entry) => entry.mechanism === 'pg_trgm')?.status === 'in-use',
    indexAudit.extensions.map((entry) => `${entry.mechanism}=${entry.status}`).join(' '),
  );
  await db.execute(sql`drop table index_audit_probe`);

  // --- Job queue (database.md §1/§19/§23): dedupe, claim, settle ----
  const jobKind = `smoke-job-${suffix}`;
  const firstJob = await enqueueJob(db, {
    kind: jobKind,
    workspaceId: workspace.id,
    userId,
    dedupeKey: `smoke-dedupe-${suffix}`,
    payload: { nodeId: 'n1', apiKey: 'must-not-store' },
    maxAttempts: 2,
  });
  const twin = await enqueueJob(db, {
    kind: jobKind,
    workspaceId: workspace.id,
    userId,
    dedupeKey: `smoke-dedupe-${suffix}`,
    payload: { nodeId: 'n2' },
  });
  const [storedJob] = await db.select().from(jobs).where(eq(jobs.id, firstJob.id));
  check(
    'job enqueue dedupes on the active key and redacts secret payload keys',
    !firstJob.deduped &&
      twin.deduped &&
      twin.id === firstJob.id &&
      (storedJob?.payload as Record<string, unknown>)?.apiKey === '[redacted]',
    `id=${firstJob.id} twin=${twin.id}`,
  );
  const otherJob = await enqueueJob(db, { kind: jobKind, userId, payload: { nodeId: 'n3' } });
  const unregistered = await enqueueJob(db, { kind: `${jobKind}-unregistered`, userId });
  const [claimA, claimB] = await Promise.all([
    claimJobs(db, { workerId: 'smoke-a', kinds: [jobKind], batchSize: 1 }),
    claimJobs(db, { workerId: 'smoke-b', kinds: [jobKind], batchSize: 1 }),
  ]);
  const claimedIds = [...claimA, ...claimB].map((job) => job.id);
  check(
    'concurrent workers partition due jobs and skip unregistered kinds',
    claimedIds.length === 2 &&
      new Set(claimedIds).size === 2 &&
      claimedIds.includes(firstJob.id) &&
      claimedIds.includes(otherJob.id) &&
      !claimedIds.includes(unregistered.id),
    `claimed=${claimedIds.join(',')}`,
  );
  const holderOfFirst = claimA.some((job) => job.id === firstJob.id) ? 'smoke-a' : 'smoke-b';
  const stranger = holderOfFirst === 'smoke-a' ? 'smoke-b' : 'smoke-a';
  check(
    'only the lease holder settles a job',
    !(await completeJob(db, { jobId: firstJob.id, workerId: stranger })),
  );
  const failedOnce = await failJob(db, {
    jobId: firstJob.id,
    workerId: holderOfFirst,
    error: 'smoke transient failure',
  });
  const [afterFail] = await db.select().from(jobs).where(eq(jobs.id, firstJob.id));
  check(
    'failed job retries with backoff while attempts remain',
    failedOnce === 'pending' &&
      afterFail?.status === 'pending' &&
      afterFail.attempts === 1 &&
      (afterFail.runAt?.getTime() ?? 0) > Date.now(),
    `runAt=${afterFail?.runAt?.toISOString()}`,
  );
  await db
    .update(jobs)
    .set({ runAt: new Date(Date.now() - 1000) })
    .where(eq(jobs.id, firstJob.id));
  const [reclaimed] = await claimJobs(db, {
    workerId: 'smoke-c',
    kinds: [jobKind],
    batchSize: 1,
  });
  const deadStatus = await failJob(db, {
    jobId: firstJob.id,
    workerId: 'smoke-c',
    error: 'smoke final failure',
  });
  const [deadJob] = await db.select().from(jobs).where(eq(jobs.id, firstJob.id));
  check(
    'job dead-letters when the attempt budget is spent, error kept',
    reclaimed?.id === firstJob.id &&
      reclaimed.attempts === 2 &&
      deadStatus === 'dead_letter' &&
      deadJob?.status === 'dead_letter' &&
      deadJob.lastError === 'smoke final failure' &&
      deadJob.deadLetteredAt !== null,
  );
  const reenqueued = await enqueueJob(db, {
    kind: jobKind,
    userId,
    dedupeKey: `smoke-dedupe-${suffix}`,
  });
  check(
    'dedupe key frees after dead-letter so the logical job can re-enqueue',
    !reenqueued.deduped && reenqueued.id !== firstJob.id,
    `new=${reenqueued.id}`,
  );
  await db
    .update(jobs)
    .set({ leaseExpiresAt: new Date(Date.now() - 1000) })
    .where(eq(jobs.id, otherJob.id));
  const reclaimBatch = await claimJobs(db, {
    workerId: 'smoke-d',
    kinds: [jobKind],
    batchSize: 5,
  });
  const leaseReclaim = reclaimBatch.find((job) => job.id === otherJob.id);
  check(
    'expired lease reclaims a crashed worker job',
    leaseReclaim?.attempts === 2,
    `claimed=${reclaimBatch.map((job) => job.id).join(',')}`,
  );
  await completeJob(db, { jobId: otherJob.id, workerId: 'smoke-d' });

  // --- Jobs worker + built-in handlers (database.md §2/§9/§15) -----
  const workerContext = { db, blobStore: store };
  const runWorker = () =>
    runJobsOnce(createJobsStore(db), builtInJobHandlers, {
      workerId: 'smoke-worker',
      context: workerContext,
    });
  const exportJob = await enqueueWorkspaceExport(db, { workspaceId: workspace.id, userId });
  const exportTwin = await enqueueWorkspaceExport(db, { workspaceId: workspace.id, userId });
  const exportRun = await runWorker();
  const [exportJobRow] = await db.select().from(jobs).where(eq(jobs.id, exportJob.id));
  const [exportAudit] = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.action, 'workspace.exported'), eq(auditEvents.userId, userId)))
    .orderBy(asc(auditEvents.id));
  const exportMeta = (exportAudit?.metadata ?? {}) as Record<string, unknown>;
  const exportSha = typeof exportMeta.blobSha === 'string' ? exportMeta.blobSha : '';
  if (exportSha) createdShas.push(exportSha);
  const artefact = exportSha
    ? (JSON.parse(new TextDecoder().decode(await store.get(exportSha))) as {
        workspaceId?: string;
        tables?: Record<string, unknown>;
        // biome-ignore lint/style/useNamingConvention: manifest rows carry SQL column names
        blobs?: { sha256?: string; object_prefix?: string }[];
        blobsTruncated?: boolean;
        objects?: {
          sha256?: string;
          objectPrefix?: string;
          dataBase64?: string | null;
          omittedReason?: string | null;
        }[];
      })
    : null;
  const exportedObject = artefact?.objects?.find((object) => object.sha256 === upload1.sha256);
  check(
    'worker runs workspace export job to a content-addressed artefact, deduped enqueue',
    exportTwin.deduped &&
      exportTwin.id === exportJob.id &&
      exportRun.completed >= 1 &&
      exportJobRow?.status === 'completed' &&
      artefact?.workspaceId === workspace.id &&
      Object.keys(artefact?.tables ?? {}).length > 0 &&
      Array.isArray(artefact?.blobs) &&
      artefact?.blobsTruncated === false &&
      artefact.blobs.some(
        (blob) =>
          blob.sha256 === upload1.sha256 &&
          blob.object_prefix === `${upload1.sha256.slice(0, 2)}/${upload1.sha256.slice(2, 4)}/`,
      ) &&
      exportedObject?.objectPrefix ===
        `${upload1.sha256.slice(0, 2)}/${upload1.sha256.slice(2, 4)}/` &&
      exportedObject?.omittedReason === null &&
      Buffer.from(exportedObject?.dataBase64 ?? '', 'base64').toString() ===
        `hello blobs ${suffix}` &&
      Number(exportMeta.objectsIncluded) >= 1 &&
      exportMeta.objectsOmitted === 0,
    `job=${exportJob.id} sha=${exportSha.slice(0, 12)} tables=${Object.keys(artefact?.tables ?? {}).length} objects=${exportMeta.objectsIncluded}/${exportMeta.objectsOmitted}`,
  );

  const pngBytes = new Uint8Array(
    await sharp({
      create: { width: 64, height: 32, channels: 3, background: { r: 90, g: 30, b: 120 } },
    })
      .png()
      .toBuffer(),
  );
  const imageUpload = await uploadBlob(db, store, {
    userId,
    workspaceId: workspace.id,
    name: 'smoke.png',
    contentType: 'image/png',
    bytes: pngBytes,
  });
  createdShas.push(imageUpload.sha256);
  const derivativeJob = await enqueueMediaDerivative(db, {
    nodeId: imageUpload.nodeId,
    workspaceId: workspace.id,
    userId,
    sourceSha: imageUpload.sha256,
    derivativeKind: 'thumbnail',
  });
  await runWorker();
  const derivativeRows = await db
    .select()
    .from(mediaDerivatives)
    .where(eq(mediaDerivatives.nodeId, imageUpload.nodeId));
  const derivative = derivativeRows[0];
  if (derivative) createdShas.push(derivative.blobSha);
  const derivativeBytes = derivative ? await store.get(derivative.blobSha) : new Uint8Array();
  const derivativeMeta = (derivative?.metadata ?? {}) as Record<string, unknown>;
  const derivativeAgain = await enqueueMediaDerivative(db, {
    nodeId: imageUpload.nodeId,
    workspaceId: workspace.id,
    userId,
    sourceSha: imageUpload.sha256,
    derivativeKind: 'thumbnail',
  });
  await runWorker();
  const derivativeRowsAfter = await db
    .select()
    .from(mediaDerivatives)
    .where(eq(mediaDerivatives.nodeId, imageUpload.nodeId));
  const [derivativeAgainRow] = await db.select().from(jobs).where(eq(jobs.id, derivativeAgain.id));
  check(
    'image upload queues its thumbnail job in the upload transaction, manual enqueue dedupes',
    imageUpload.derivativeJobs.length === 1 &&
      imageUpload.derivativeJobs[0]?.kind === 'thumbnail' &&
      derivativeJob.deduped &&
      derivativeJob.id === imageUpload.derivativeJobs[0]?.jobId,
    `job=${imageUpload.derivativeJobs[0]?.jobId}`,
  );
  check(
    'worker produces thumbnail derivative blob, re-run is an idempotent no-op',
    derivativeRows.length === 1 &&
      derivative?.kind === 'thumbnail' &&
      derivative.recipeVersion === 1 &&
      derivativeMeta.width === 64 &&
      derivativeMeta.sourceSha === imageUpload.sha256 &&
      new TextDecoder().decode(derivativeBytes.slice(0, 4)) === 'RIFF' &&
      derivativeRowsAfter.length === 1 &&
      derivativeAgainRow?.status === 'completed',
    `job=${derivativeJob.id} derivative=${derivative?.blobSha.slice(0, 12)}`,
  );

  // --- Upload-flow derivatives: version refresh, waveform, proxy ---
  const pngBytesV2 = new Uint8Array(
    await sharp({
      create: { width: 32, height: 32, channels: 3, background: { r: 10, g: 160, b: 40 } },
    })
      .png()
      .toBuffer(),
  );
  const imageUploadV2 = await uploadBlob(db, store, {
    userId,
    workspaceId: workspace.id,
    nodeId: imageUpload.nodeId,
    name: 'smoke.png',
    contentType: 'image/png',
    bytes: pngBytesV2,
  });
  createdShas.push(imageUploadV2.sha256);
  await runWorker();
  const refreshedRows = await db
    .select()
    .from(mediaDerivatives)
    .where(eq(mediaDerivatives.nodeId, imageUpload.nodeId));
  const refreshed = refreshedRows[0];
  if (refreshed) createdShas.push(refreshed.blobSha);
  const refreshedMeta = (refreshed?.metadata ?? {}) as Record<string, unknown>;
  check(
    'new node version queues a refresh and the thumbnail follows the new source',
    imageUploadV2.versionNo === 2 &&
      imageUploadV2.derivativeJobs.length === 1 &&
      !imageUploadV2.derivativeJobs[0]?.deduped &&
      refreshedRows.length === 1 &&
      refreshedMeta.sourceSha === imageUploadV2.sha256 &&
      refreshedMeta.width === 32,
    `job=${imageUploadV2.derivativeJobs[0]?.jobId} source=${String(refreshedMeta.sourceSha).slice(0, 12)}`,
  );

  const wavSampleRate = 16_000;
  const wavBytes = new Uint8Array(44 + wavSampleRate * 2);
  {
    const view = new DataView(wavBytes.buffer);
    const ascii = (offset: number, text: string) => {
      for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
    };
    ascii(0, 'RIFF');
    view.setUint32(4, 36 + wavSampleRate * 2, true);
    ascii(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, wavSampleRate, true);
    view.setUint32(28, wavSampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    ascii(36, 'data');
    view.setUint32(40, wavSampleRate * 2, true);
    for (let i = 0; i < wavSampleRate; i++) {
      view.setInt16(
        44 + i * 2,
        Math.round(Math.sin((2 * Math.PI * 440 * i) / wavSampleRate) * 20_000),
        true,
      );
    }
  }
  const audioUpload = await uploadBlob(db, store, {
    userId,
    workspaceId: workspace.id,
    name: 'smoke.wav',
    contentType: 'audio/wav',
    bytes: wavBytes,
  });
  createdShas.push(audioUpload.sha256);
  await runWorker();
  const waveformRows = await db
    .select()
    .from(mediaDerivatives)
    .where(eq(mediaDerivatives.nodeId, audioUpload.nodeId));
  const waveform = waveformRows[0];
  if (waveform) createdShas.push(waveform.blobSha);
  const waveformJson = waveform
    ? (JSON.parse(new TextDecoder().decode(await store.get(waveform.blobSha))) as {
        buckets?: number;
        peaks?: number[];
      })
    : null;
  const [waveformJobRow] = audioUpload.derivativeJobs[0]
    ? await db.select().from(jobs).where(eq(jobs.id, audioUpload.derivativeJobs[0].jobId))
    : [];
  check(
    'audio upload queues waveform job and worker stores 240-peak JSON derivative',
    audioUpload.derivativeJobs.length === 1 &&
      audioUpload.derivativeJobs[0]?.kind === 'waveform' &&
      waveformJobRow?.status === 'completed' &&
      waveformRows.length === 1 &&
      waveform?.kind === 'waveform' &&
      waveformJson?.buckets === 240 &&
      waveformJson.peaks?.length === 240 &&
      Math.max(...(waveformJson.peaks ?? [0])) === 1,
    `job=${audioUpload.derivativeJobs[0]?.jobId} derivative=${waveform?.blobSha.slice(0, 12)}`,
  );

  const videoFixture = spawnSync(
    process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg',
    [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=640x360:rate=15:duration=1',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=1',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-shortest',
      '-movflags',
      '+frag_keyframe+empty_moov+default_base_moof',
      '-f',
      'mp4',
      'pipe:1',
    ],
    { maxBuffer: 32 * 1024 * 1024 },
  );
  if (videoFixture.status !== 0) throw new Error('ffmpeg video fixture failed');
  const videoUpload = await uploadBlob(db, store, {
    userId,
    workspaceId: workspace.id,
    name: 'smoke.mp4',
    contentType: 'video/mp4',
    bytes: new Uint8Array(videoFixture.stdout),
  });
  createdShas.push(videoUpload.sha256);
  await runWorker();
  const proxyRows = await db
    .select()
    .from(mediaDerivatives)
    .where(eq(mediaDerivatives.nodeId, videoUpload.nodeId));
  const proxy = proxyRows.find((row) => row.kind === 'proxy');
  const hls = proxyRows.find((row) => row.kind === 'hls');
  if (proxy) createdShas.push(proxy.blobSha);
  if (hls) createdShas.push(hls.blobSha);
  const hlsSegments = ((hls?.metadata ?? {}) as { segments?: { sha256: string }[] }).segments ?? [];
  for (const segment of hlsSegments) createdShas.push(segment.sha256);
  const hlsPlaylist = hls ? new TextDecoder().decode(await store.get(hls.blobSha)) : '';
  const proxyBytes = proxy ? await store.get(proxy.blobSha) : new Uint8Array();
  const [proxyBlobRow] = proxy
    ? await db.select().from(blobs).where(eq(blobs.sha256, proxy.blobSha))
    : [];
  const [proxyJobRow] = videoUpload.derivativeJobs[0]
    ? await db.select().from(jobs).where(eq(jobs.id, videoUpload.derivativeJobs[0].jobId))
    : [];
  check(
    'video upload queues proxy job and worker stores fragmented MP4 derivative',
    videoUpload.derivativeJobs.length === 2 &&
      videoUpload.derivativeJobs[0]?.kind === 'proxy' &&
      videoUpload.derivativeJobs[1]?.kind === 'hls' &&
      proxyJobRow?.status === 'completed' &&
      proxyRows.length === 2 &&
      proxy?.kind === 'proxy' &&
      proxyBlobRow?.contentType === 'video/mp4' &&
      new TextDecoder().decode(proxyBytes.slice(4, 8)) === 'ftyp',
    `job=${videoUpload.derivativeJobs[0]?.jobId} derivative=${proxy?.blobSha.slice(0, 12)} bytes=${proxyBytes.byteLength}`,
  );
  check(
    'video upload HLS derivative stores playlist plus segment blobs',
    hlsPlaylist.startsWith('#EXTM3U') &&
      hlsSegments.length > 0 &&
      (await store.head(hlsSegments[0]?.sha256 ?? '')) !== null,
    `segments=${hlsSegments.length}`,
  );

  const refusedErasure = await enqueueWorkspaceErasure(db, {
    workspaceId: workspace.id,
    userId: otherId,
  });
  await runWorker();
  const [refusedRow] = await db.select().from(jobs).where(eq(jobs.id, refusedErasure.id));
  const [mainStillThere] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, workspace.id));
  check(
    'erasure handler re-checks ownership at execution and refuses a non-owner',
    refusedRow?.status === 'pending' &&
      (refusedRow.lastError ?? '').includes('refused at execution: not-owner') &&
      mainStillThere?.id === workspace.id,
    `lastError=${refusedRow?.lastError}`,
  );
  await db.delete(jobs).where(eq(jobs.id, refusedErasure.id));

  const [doomed] = await db
    .insert(workspaces)
    .values({ ownerId: userId, name: 'Doomed', slug: `doomed-${suffix}` })
    .returning();
  if (!doomed) throw new Error('doomed workspace seed failed');
  await db.insert(workspaceMembers).values({ workspaceId: doomed.id, userId, role: 'owner' });
  const lateExport = await enqueueWorkspaceExport(db, { workspaceId: doomed.id, userId });
  const erasureJob = await enqueueWorkspaceErasure(db, { workspaceId: doomed.id, userId });
  await runWorker();
  const [doomedAfter] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, doomed.id));
  const [erasureJobRow] = await db.select().from(jobs).where(eq(jobs.id, erasureJob.id));
  const [erasureAudit] = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.action, 'workspace.erased'), eq(auditEvents.entityId, doomed.id)));
  const [lateExportRow] = await db.select().from(jobs).where(eq(jobs.id, lateExport.id));
  check(
    'worker erases workspace ahead of queued export, audit survives, export no-ops',
    !doomedAfter &&
      erasureJobRow?.status === 'completed' &&
      erasureAudit?.entityId === doomed.id &&
      lateExportRow?.status === 'completed',
    `job=${erasureJob.id} lateExport=${lateExport.id}`,
  );

  const failKind = `smoke-fail-${suffix}`;
  const poison = await enqueueJob(db, { kind: failKind, userId, maxAttempts: 1 });
  const poisonRun = await runJobsOnce(
    createJobsStore(db),
    [
      {
        kind: failKind,
        handle: async () => {
          throw new Error('smoke poison handler');
        },
      },
    ],
    { workerId: 'smoke-worker', context: workerContext },
  );
  const [poisonRow] = await db.select().from(jobs).where(eq(jobs.id, poison.id));
  const [unregisteredRow] = await db.select().from(jobs).where(eq(jobs.id, unregistered.id));
  check(
    'worker dead-letters a poison job and leaves unregistered kinds pending',
    poisonRun.deadLettered === 1 &&
      poisonRow?.status === 'dead_letter' &&
      poisonRow.lastError === 'smoke poison handler' &&
      unregisteredRow?.status === 'pending',
    `poison=${poison.id} unregistered=${unregistered.id}`,
  );

  // --- Async account erasure (database.md §2): recheck + audit -----
  process.env.DOCKFLOW_USER_WORKSPACE_DIR = path.join(blobRoot, 'user-roots');
  const neighbourId = `dbwiring-neighbour-${suffix}`;
  await db.insert(user).values({
    id: neighbourId,
    name: 'DB Neighbour',
    email: `${neighbourId}@test.invalid`,
    emailVerified: true,
  });

  // Execution re-check: sole-member at enqueue, neighbour joins
  // while queued without a transfer — the job must refuse whole.
  const refusedAccountId = `dbwiring-refused-${suffix}`;
  await db.insert(user).values({
    id: refusedAccountId,
    name: 'DB Refused',
    email: `${refusedAccountId}@test.invalid`,
    emailVerified: true,
  });
  const [refusedShared] = await db
    .insert(workspaces)
    .values({ ownerId: refusedAccountId, name: 'Refused', slug: `refused-${suffix}` })
    .returning();
  if (!refusedShared) throw new Error('refused workspace seed failed');
  await db
    .insert(workspaceMembers)
    .values([{ workspaceId: refusedShared.id, userId: refusedAccountId, role: 'owner' }]);
  const refusedAccountJob = await enqueueAccountErasure(db, { userId: refusedAccountId });
  await db
    .insert(workspaceMembers)
    .values({ workspaceId: refusedShared.id, userId: neighbourId, role: 'member' });
  await runWorker();
  const [refusedAccountRow] = await db.select().from(jobs).where(eq(jobs.id, refusedAccountJob.id));
  const [refusedStillThere] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, refusedAccountId));
  check(
    'account erasure handler re-plans at execution and refuses a newly-shared workspace',
    refusedAccountRow?.status === 'pending' &&
      (refusedAccountRow.lastError ?? '').includes(
        'refused at execution: shared-workspace-owner',
      ) &&
      refusedStillThere?.id === refusedAccountId,
    `lastError=${refusedAccountRow?.lastError}`,
  );
  await db.delete(jobs).where(eq(jobs.id, refusedAccountJob.id));
  await db.delete(user).where(eq(user.id, refusedAccountId));

  // Owner re-check: promoted to install owner while queued (here:
  // enqueued directly as owner) — erasure refuses, account intact.
  const ownerAccountId = `dbwiring-owner-${suffix}`;
  await db.insert(user).values({
    id: ownerAccountId,
    name: 'DB Owner',
    email: `${ownerAccountId}@test.invalid`,
    emailVerified: true,
    role: 'owner',
  });
  const ownerJob = await enqueueAccountErasure(db, { userId: ownerAccountId });
  await runWorker();
  const [ownerJobRow] = await db.select().from(jobs).where(eq(jobs.id, ownerJob.id));
  const [ownerStillThere] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ownerAccountId));
  check(
    'account erasure handler re-checks install ownership at execution',
    ownerJobRow?.status === 'pending' &&
      (ownerJobRow.lastError ?? '').includes('refused at execution: install-owner') &&
      ownerStillThere?.id === ownerAccountId,
    `lastError=${ownerJobRow?.lastError}`,
  );
  await db.delete(jobs).where(eq(jobs.id, ownerJob.id));
  await db.delete(user).where(eq(user.id, ownerAccountId));

  // Happy path: personal workspace erases, shared transfers to the
  // named member, neighbour and audit trail survive.
  const victimId = `dbwiring-victim-${suffix}`;
  await db.insert(user).values({
    id: victimId,
    name: 'DB Victim',
    email: `${victimId}@test.invalid`,
    emailVerified: true,
  });
  const [victimPersonal] = await db
    .insert(workspaces)
    .values({
      ownerId: victimId,
      name: 'Personal',
      slug: `personal-${suffix}`,
      kind: 'personal',
    })
    .returning();
  const [victimShared] = await db
    .insert(workspaces)
    .values({ ownerId: victimId, name: 'Shared', slug: `shared-${suffix}` })
    .returning();
  if (!victimPersonal || !victimShared) throw new Error('victim workspace seed failed');
  await db.insert(workspaceMembers).values([
    { workspaceId: victimPersonal.id, userId: victimId, role: 'owner' },
    { workspaceId: victimShared.id, userId: victimId, role: 'owner' },
    { workspaceId: victimShared.id, userId: neighbourId, role: 'member' },
  ]);
  const victimRoot = await ensureUserWorkspace(victimId);
  await writeFile(path.join(victimRoot.files, 'note.txt'), 'erase me');
  // Enqueue + queued audit in one transaction, exactly as
  // admin.eraseMyAccountAsync does after its confirmation gate.
  const accountJob = await db.transaction(async (tx) => {
    const queued = await enqueueAccountErasure(tx, {
      userId: victimId,
      transfers: [{ workspaceId: victimShared.id, toUserId: neighbourId }],
    });
    await writeAuditAndOutbox(tx, {
      userId: victimId,
      actorType: 'user',
      actorId: victimId,
      action: 'account.erasure.queued',
      entityType: 'user',
      entityId: victimId,
      metadata: { jobId: queued.id, deduped: queued.deduped },
      topic: 'account.erasure.queued',
      payload: { userId: victimId, jobId: queued.id },
    });
    return queued;
  });
  const accountTwin = await enqueueAccountErasure(db, {
    userId: victimId,
    transfers: [{ workspaceId: victimShared.id, toUserId: neighbourId }],
  });
  await runWorker();
  const [accountJobRow] = await db.select().from(jobs).where(eq(jobs.id, accountJob.id));
  const [victimAfter] = await db.select({ id: user.id }).from(user).where(eq(user.id, victimId));
  const [personalAfter] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, victimPersonal.id));
  const [sharedAfter] = await db
    .select({ ownerId: workspaces.ownerId })
    .from(workspaces)
    .where(eq(workspaces.id, victimShared.id));
  const [neighbourAfter] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, neighbourId));
  const accountAudits = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.entityId, victimId))
    .orderBy(asc(auditEvents.id));
  const queuedAudit = accountAudits.find((row) => row.action === 'account.erasure.queued');
  const erasedAudit = accountAudits.find((row) => row.action === 'account.erased');
  const erasedOutbox = await db
    .select()
    .from(outboxEvents)
    .where(eq(outboxEvents.topic, 'account.erased'));
  const victimRootGone = await access(victimRoot.root).then(
    () => false,
    () => true,
  );
  check(
    'worker erases account async: personal gone, shared transferred, neighbour intact, deduped',
    accountTwin.deduped &&
      accountTwin.id === accountJob.id &&
      accountJobRow?.status === 'completed' &&
      accountJobRow.userId === null &&
      !victimAfter &&
      !personalAfter &&
      sharedAfter?.ownerId === neighbourId &&
      neighbourAfter?.id === neighbourId &&
      victimRootGone,
    `job=${accountJob.id} status=${accountJobRow?.status} sharedOwner=${sharedAfter?.ownerId}`,
  );
  check(
    'account erasure audit survives set-null with no erased identity, outbox trail kept',
    queuedAudit?.userId === null &&
      queuedAudit.actorId === null &&
      erasedAudit?.userId === null &&
      erasedAudit.actorType === 'system' &&
      erasedAudit.actorId === `job:${accountJob.id}` &&
      erasedOutbox.some(
        (row) =>
          (row.payload as Record<string, unknown>)?.userId === victimId && row.userId === null,
      ),
    `audits=${accountAudits.map((row) => row.action).join(',')}`,
  );
  // At-least-once: a re-claim after the erasure commit carries a
  // set-null user_id; the payload id still finishes file removal
  // and completes as a no-op.
  await mkdir(victimRoot.files, { recursive: true });
  await writeFile(path.join(victimRoot.files, 'leftover.txt'), 'erase me too');
  await accountErasureHandler.handle(
    {
      id: accountJob.id,
      workspaceId: null,
      userId: null,
      kind: 'account.erase',
      payload: {
        userId: victimId,
        transfers: [{ workspaceId: victimShared.id, toUserId: neighbourId }],
      },
      priority: 10,
      attempts: 2,
      maxAttempts: 5,
      dedupeKey: null,
      requestId: null,
      runAt: new Date(),
      createdAt: new Date(),
    },
    workerContext,
  );
  const leftoverGone = await access(victimRoot.root).then(
    () => false,
    () => true,
  );
  check('re-claimed account erasure job no-ops and finishes file removal', leftoverGone);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.append_only_purge', 'on', true)`);
    await tx.delete(auditEvents).where(eq(auditEvents.entityId, victimId));
  });
  await db.execute(sql`delete from outbox_events where payload->>'userId' = ${victimId}`);
  await db.delete(jobs).where(eq(jobs.id, accountJob.id));
  await db.delete(user).where(eq(user.id, neighbourId));
  delete process.env.DOCKFLOW_USER_WORKSPACE_DIR;

  // --- Storage quota + clipboard blobs + audit indexes + api tokens --
  // (database.md §9 quota/clipboard, §10 audit indexes, §22/§23 tokens)
  const logicalRows = await db.execute(sql`
    select
      coalesce((select sum(b.size_bytes) from file_versions fv
        join blobs b on b.sha256 = fv.blob_sha where fv.workspace_id = ${workspace.id}), 0)
      + coalesce((select sum(b.size_bytes) from media_derivatives md
        join blobs b on b.sha256 = md.blob_sha where md.workspace_id = ${workspace.id}), 0)
      + coalesce((select sum(b.size_bytes) from media_derivatives md
        cross join lateral jsonb_array_elements(coalesce(md.metadata->'segments', '[]'::jsonb)) seg
        join blobs b on b.sha256 = seg->>'sha256' where md.workspace_id = ${workspace.id}), 0)
      + coalesce((select sum(b.size_bytes) from doc_versions dv
        join blobs b on b.sha256 = dv.blob_sha where dv.workspace_id = ${workspace.id}), 0)
      as total,
      coalesce((select sum(b.size_bytes) from file_versions fv
        join blobs b on b.sha256 = fv.blob_sha where fv.workspace_id = ${workspace.id}), 0)
      as file_only`);
  const logicalTotal = Number((logicalRows.rows[0] as { total: string }).total);
  const fileOnlyTotal = Number((logicalRows.rows[0] as { file_only: string }).file_only);
  await db
    .update(workspaces)
    .set({ storageBytes: logicalTotal + 999_999 })
    .where(eq(workspaces.id, workspace.id));
  const reconciled = await reconcileWorkspaceStorage(db);
  const [storageRow] = await db
    .select({ storageBytes: workspaces.storageBytes })
    .from(workspaces)
    .where(eq(workspaces.id, workspace.id));
  check(
    'storage reconcile corrects drifted storage_bytes to the logical sum',
    reconciled.corrected >= 1 && storageRow?.storageBytes === logicalTotal,
    `${storageRow?.storageBytes} vs logical ${logicalTotal}`,
  );
  // Quota enforcement charges derivatives/doc versions too: a quota
  // that only fits file-version bytes must refuse the next upload
  // whenever non-file logical bytes exist in the workspace.
  let quotaRefused = false;
  try {
    await uploadBlob(db, store, {
      userId,
      workspaceId: workspace.id,
      name: 'quota.txt',
      bytes: new TextEncoder().encode(`quota ${suffix}`),
      quotaBytes: fileOnlyTotal + 64,
    });
  } catch (error) {
    quotaRefused = String(error).includes('quota');
  }
  check(
    'upload quota charges the full logical sum, not file versions alone',
    logicalTotal > fileOnlyTotal ? quotaRefused : !quotaRefused,
    `logical=${logicalTotal} fileOnly=${fileOnlyTotal} refused=${quotaRefused}`,
  );

  const clipBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, ...new TextEncoder().encode(suffix)]);
  const [legacyClip] = await db
    .insert(clipboardItems)
    .values({
      userId,
      kind: 'image',
      imageDataUrl: `data:image/png;base64,${clipBytes.toString('base64')}`,
      preview: 'legacy image',
      hash: `legacy-${suffix}`,
    })
    .returning();
  const [brokenClip] = await db
    .insert(clipboardItems)
    .values({
      userId,
      kind: 'image',
      imageDataUrl: 'data:image/png;base64,!!!broken!!!',
      preview: 'broken image',
      hash: `broken-${suffix}`,
    })
    .returning();
  const clipBackfill = await backfillClipboardImages(db, store);
  const [movedClip] = await db
    .select()
    .from(clipboardItems)
    .where(eq(clipboardItems.id, legacyClip!.id));
  const [keptClip] = await db
    .select()
    .from(clipboardItems)
    .where(eq(clipboardItems.id, brokenClip!.id));
  if (movedClip?.imageBlobSha) createdShas.push(movedClip.imageBlobSha);
  check(
    'clipboard backfill moves image bytes to blobs and clears the data URL',
    clipBackfill.moved >= 1 &&
      movedClip?.imageDataUrl === null &&
      movedClip?.imageBlobSha === sha256Hex(clipBytes) &&
      Buffer.from(await store.get(movedClip.imageBlobSha)).equals(clipBytes),
  );
  check(
    'unparseable clipboard data URL is left in place, never destroyed',
    clipBackfill.skipped >= 1 && keptClip?.imageDataUrl === 'data:image/png;base64,!!!broken!!!',
  );
  await db
    .update(blobs)
    .set({ createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) })
    .where(eq(blobs.sha256, movedClip!.imageBlobSha!));
  await runBlobGc(db, store, { graceMs: 7 * 24 * 60 * 60 * 1000 });
  const clipBlobLeft = await db
    .select()
    .from(blobs)
    .where(eq(blobs.sha256, movedClip!.imageBlobSha!));
  check('blob GC keeps clipboard-referenced image bytes', clipBlobLeft.length === 1);
  await db.delete(clipboardItems).where(eq(clipboardItems.userId, userId));

  const auditIndexes = await db.execute(sql`
    select indexname, indexdef from pg_indexes
    where tablename = 'audit_events'
      and indexname in ('audit_events_workspace_idx', 'audit_events_entity_idx')
    order by indexname`);
  const auditDefs = (auditIndexes.rows as Array<{ indexname: string; indexdef: string }>).map(
    (row) => row.indexdef,
  );
  check(
    'audit indexes are newest-first per workspace and per entity (§10)',
    auditDefs.length === 2 &&
      auditDefs.every((def) => def.includes('created_at DESC')) &&
      auditDefs.some((def) => def.includes('entity_type') && def.includes('entity_id')),
    auditDefs.join(' | '),
  );

  const tokenHash = sha256Hex(new TextEncoder().encode(`token-${suffix}`));
  const [boundWorkspace] = await db
    .insert(workspaces)
    .values({ ownerId: userId, name: 'Bound', slug: `bound-${suffix}` })
    .returning();
  await db.insert(mcpTokens).values({
    id: `tok-${suffix}`,
    userId,
    name: 'smoke',
    tokenHash,
    prefix: 'dfmcp_smoke',
    scopes: ['read'],
    workspaceId: boundWorkspace?.id,
    workspaceRole: 'owner',
  });
  const tokenRefusals: Array<[string, () => Promise<unknown>]> = [
    [
      'duplicate token hash is refused',
      () =>
        db.insert(mcpTokens).values({
          id: `tok-dup-${suffix}`,
          userId,
          name: 'dup',
          tokenHash,
          prefix: 'dfmcp_dup',
        }),
    ],
    [
      'non-sha256 token hash is refused',
      () =>
        db.insert(mcpTokens).values({
          id: `tok-bad-${suffix}`,
          userId,
          name: 'bad',
          tokenHash: 'not-a-hash',
          prefix: 'dfmcp_bad',
        }),
    ],
    [
      'out-of-set token scope is refused',
      () =>
        db.insert(mcpTokens).values({
          id: `tok-scope-${suffix}`,
          userId,
          name: 'scope',
          tokenHash: sha256Hex(new TextEncoder().encode(`scope-${suffix}`)),
          prefix: 'dfmcp_scope',
          scopes: ['admin'],
        }),
    ],
    [
      'workspace binding without role snapshot is refused',
      () =>
        db.insert(mcpTokens).values({
          id: `tok-pair-${suffix}`,
          userId,
          name: 'pair',
          tokenHash: sha256Hex(new TextEncoder().encode(`pair-${suffix}`)),
          prefix: 'dfmcp_pair',
          workspaceId: boundWorkspace?.id,
        }),
    ],
  ];
  for (const [name, attempt] of tokenRefusals) {
    let refusedToken = false;
    try {
      await attempt();
    } catch {
      refusedToken = true;
    }
    check(name, refusedToken);
  }
  await db.delete(workspaces).where(eq(workspaces.id, boundWorkspace!.id));
  const boundTokensLeft = await db
    .select()
    .from(mcpTokens)
    .where(eq(mcpTokens.id, `tok-${suffix}`));
  check('deleting a workspace cascades its bound api tokens', boundTokensLeft.length === 0);

  // --- Participants + node sharing (database.md §1, migration 0052) --
  const [shareConversation] = await db
    .insert(conversations)
    .values({
      userId,
      workspaceId: workspace.id,
      title: 'Participants',
      kind: 'chat',
      lastSeq: 5,
      lastReadSeq: 2,
    })
    .returning();
  if (!shareConversation) throw new Error('participant conversation seed failed');
  await ensureConversationParticipant(db, {
    conversationId: shareConversation.id,
    userId,
    workspaceId: workspace.id,
    role: 'owner',
    lastReadSeq: 2,
  });
  await ensureConversationParticipant(db, {
    conversationId: shareConversation.id,
    userId: otherId,
    workspaceId: workspace.id,
    role: 'member',
  });
  const advanced = await advanceParticipantReadCursor(db, {
    conversationId: shareConversation.id,
    userId,
    workspaceId: workspace.id,
    seq: 4,
  });
  const rewound = await advanceParticipantReadCursor(db, {
    conversationId: shareConversation.id,
    userId,
    workspaceId: workspace.id,
    seq: 3,
  });
  const [projected] = await db
    .select({ lastReadSeq: conversations.lastReadSeq })
    .from(conversations)
    .where(eq(conversations.id, shareConversation.id));
  check(
    'participant cursor advances monotonically and syncs the owner projection',
    advanced === 4 && rewound === 4 && projected?.lastReadSeq === 4,
    `${advanced}/${rewound}/${projected?.lastReadSeq}`,
  );
  await setParticipantMuted(db, {
    conversationId: shareConversation.id,
    userId: otherId,
    workspaceId: workspace.id,
    muted: true,
  });
  const participants = await listConversationParticipants(db, shareConversation.id);
  check(
    'participants carry per-user role, cursor and mute',
    participants.length === 2 &&
      participants.find((row) => row.userId === userId)?.role === 'owner' &&
      participants.find((row) => row.userId === otherId)?.muted === true &&
      participants.find((row) => row.userId === otherId)?.lastReadSeq === 0,
    `${participants.length} participants`,
  );
  await refused('participant role outside owner|member is refused', () =>
    db.insert(conversationParticipants).values({
      conversationId: shareConversation.id,
      userId: `nobody-${suffix}`,
      workspaceId: workspace.id,
      role: 'root',
    }),
  );

  const [shareFolder] = await db
    .insert(nodes)
    .values({
      ownerId: userId,
      workspaceId: workspace.id,
      kind: 'folder',
      name: `Shared ${suffix}`,
    })
    .returning();
  if (!shareFolder) throw new Error('share folder seed failed');
  const [shareChild] = await db
    .insert(nodes)
    .values({
      ownerId: userId,
      workspaceId: workspace.id,
      parentId: shareFolder.id,
      kind: 'document',
      name: `Shared child ${suffix}`,
    })
    .returning();
  if (!shareChild) throw new Error('share child seed failed');
  const viewerGrant = await grantNodeShare(db, {
    nodeId: shareFolder.id,
    workspaceId: workspace.id,
    subjectUserId: otherId,
    role: 'viewer',
    grantedBy: userId,
  });
  const inherited = await effectiveNodeShareRole(db, { nodeId: shareChild.id, userId: otherId });
  check('folder share inherits to descendants', inherited === 'viewer', `${inherited}`);
  const [otherWorkspace] = await db
    .insert(workspaces)
    .values({ ownerId: otherId, name: 'Other', slug: `other-${suffix}` })
    .returning();
  if (!otherWorkspace) throw new Error('other workspace seed failed');
  await db.insert(workspaceMembers).values({
    workspaceId: otherWorkspace.id,
    userId: otherId,
    role: 'owner',
  });
  const commenterGrant = await grantNodeShare(db, {
    nodeId: shareChild.id,
    workspaceId: workspace.id,
    subjectWorkspaceId: otherWorkspace.id,
    role: 'commenter',
    grantedBy: userId,
  });
  const strongest = await effectiveNodeShareRole(db, { nodeId: shareChild.id, userId: otherId });
  check(
    'workspace-subject share resolves and strongest role wins',
    strongest === 'commenter',
    `${strongest}`,
  );
  if (viewerGrant) {
    await revokeNodeShare(db, { shareId: viewerGrant.id, workspaceId: workspace.id });
  }
  if (commenterGrant) {
    await revokeNodeShare(db, { shareId: commenterGrant.id, workspaceId: workspace.id });
  }
  const afterRevoke = await effectiveNodeShareRole(db, {
    nodeId: shareChild.id,
    userId: otherId,
  });
  check('revoked shares resolve to no access', afterRevoke === null, `${afterRevoke}`);
  await refused('share with both subjects is refused by the exclusive arc', () =>
    db.insert(nodeShares).values({
      nodeId: shareChild.id,
      workspaceId: workspace.id,
      subjectUserId: otherId,
      subjectWorkspaceId: otherWorkspace.id,
      role: 'viewer',
      grantedBy: userId,
    }),
  );
  await refused('share with no subject is refused by the exclusive arc', () =>
    db.insert(nodeShares).values({
      nodeId: shareChild.id,
      workspaceId: workspace.id,
      role: 'viewer',
      grantedBy: userId,
    }),
  );
  const { link, token } = await createShareLink(db, {
    nodeId: shareChild.id,
    workspaceId: workspace.id,
    role: 'editor',
    createdBy: userId,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  const [storedLink] = await db.select().from(shareLinks).where(eq(shareLinks.id, link.id));
  const resolved = await resolveShareLink(db, token);
  const wrongToken = await resolveShareLink(db, `${token}x`);
  check(
    'share link stores only the hash and resolves token to node + role',
    storedLink?.tokenHash === hashShareToken(token) &&
      storedLink?.tokenHash !== token &&
      resolved?.nodeId === shareChild.id &&
      resolved?.role === 'editor' &&
      wrongToken === null,
  );
  await revokeShareLink(db, { linkId: link.id, workspaceId: workspace.id });
  const revokedLink = await resolveShareLink(db, token);
  check('revoked share link resolves to nothing', revokedLink === null);
  const policyRows = await db.execute<{ count: number }>(
    sql`select count(*)::int as count from pg_policies where schemaname in ('app','auth','system')
      and tablename in ('conversation_participants', 'node_shares', 'share_links')`,
  );
  check(
    'participants/sharing RLS policies installed (7)',
    policyRows.rows[0]?.count === 7,
    `${policyRows.rows[0]?.count} policies`,
  );
  // --- Node subtypes + polymorphic removal (rows 12-13, migration 0057) --
  const [subtypeDoc] = await db
    .insert(documentStates)
    .values({
      userId,
      workspaceId: workspace.id,
      fileKey: `untitled:subtype-${suffix}`,
      title: 'Subtype doc',
      mode: 'markdown',
      sourceText: 'alpha beta gamma',
      settings: {
        comments: [
          {
            id: 'c1',
            quote: 'alpha',
            text: 'first comment',
            author: 'Smoke',
            createdAt: new Date().toISOString(),
            resolved: false,
          },
        ],
      },
    })
    .returning();
  if (!subtypeDoc) throw new Error('subtype doc seed failed');
  const subtypeDocNodeId = await db.transaction(async (tx) => {
    const nodeId = await syncNodeIdentity(tx as never, {
      ownerId: userId,
      workspaceId: workspace.id,
      kind: 'document',
      sourceId: subtypeDoc.id,
      name: 'Subtype doc',
    });
    await tx.update(documentStates).set({ nodeId }).where(eq(documentStates.id, subtypeDoc.id));
    await syncDocumentSubtype(tx, {
      nodeId,
      workspaceId: workspace.id,
      documentStateId: subtypeDoc.id,
      mode: 'markdown',
      content: null,
      sourceText: 'alpha beta gamma',
      comments: [
        {
          id: 'c1',
          quote: 'alpha',
          text: 'first comment',
          author: 'Smoke',
          createdAt: new Date().toISOString(),
          resolved: false,
        },
      ],
      authorId: userId,
    });
    return nodeId;
  });
  const [documentSubtype] = await db
    .select()
    .from(documents)
    .where(eq(documents.nodeId, subtypeDocNodeId));
  check(
    'documents subtype projects plaintext + word count keyed by node_id',
    documentSubtype?.plaintext === 'alpha beta gamma' && documentSubtype?.wordCount === 3,
    `${documentSubtype?.wordCount}`,
  );
  const projectedComments = await listNodeComments(db, subtypeDocNodeId);
  check(
    'document comments reconcile into node_comments FK to nodes.id',
    projectedComments.length === 1 && projectedComments[0]?.source === 'document',
    `${projectedComments.length}`,
  );
  const subtypeWorkbook = {
    id: `wb-${suffix}`,
    name: 'Subtype sheet',
    sheetOrder: ['tab-1'],
    sheets: {
      'tab-1': {
        id: 'tab-1',
        name: 'Data',
        rowCount: 100,
        columnCount: 5,
        cellData: {
          '0': { '0': { v: 'label' }, '1': { v: 42 }, '2': { f: '=B1*2', v: 84 } },
        },
      },
    },
  };
  const [subtypeSheet] = await db
    .insert(sheetWorkbooks)
    .values({ userId, workspaceId: workspace.id, name: 'Subtype sheet', workbook: subtypeWorkbook })
    .returning();
  if (!subtypeSheet) throw new Error('subtype sheet seed failed');
  const subtypeSheetNodeId = await db.transaction(async (tx) => {
    const nodeId = await syncNodeIdentity(tx as never, {
      ownerId: userId,
      workspaceId: workspace.id,
      kind: 'sheet',
      sourceId: subtypeSheet.id,
      name: 'Subtype sheet',
    });
    await tx.update(sheetWorkbooks).set({ nodeId }).where(eq(sheetWorkbooks.id, subtypeSheet.id));
    await syncSheetSubtype(tx, {
      nodeId,
      workspaceId: workspace.id,
      sheetWorkbookId: subtypeSheet.id,
      workbook: subtypeWorkbook,
    });
    return nodeId;
  });
  const [sheetSubtype] = await db
    .select()
    .from(sheets)
    .where(eq(sheets.nodeId, subtypeSheetNodeId));
  const subtypeTabs = await db
    .select()
    .from(sheetTabs)
    .where(eq(sheetTabs.sheetNodeId, subtypeSheetNodeId));
  const subtypeCells = await db
    .select()
    .from(sheetCells)
    .where(eq(sheetCells.sheetNodeId, subtypeSheetNodeId));
  check(
    'sheets subtype projects tabs + sparse typed cells',
    sheetSubtype?.tabCount === 1 &&
      sheetSubtype?.cellCount === 3 &&
      subtypeTabs.length === 1 &&
      subtypeCells.find((cell) => cell.colKey === 1)?.valueNumber === 42 &&
      subtypeCells.find((cell) => cell.colKey === 2)?.input === '=B1*2',
    `${sheetSubtype?.tabCount}/${sheetSubtype?.cellCount}`,
  );
  const ownerAccess = await accessibleNode(db, { userId, nodeId: subtypeDocNodeId });
  const foreignAccess = await accessibleNode(db, { userId: otherId, nodeId: subtypeDocNodeId });
  check(
    'one permission check: owner resolves, foreign user does not',
    ownerAccess?.role === 'owner' && foreignAccess === null,
  );
  if (!ownerAccess) throw new Error('owner access seed failed');
  await addNodeComment(db, {
    node: ownerAccess,
    authorId: userId,
    authorName: 'Smoke',
    body: 'direct node comment',
  });
  const tagOne = await assignNodeTag(db, { node: ownerAccess, name: `SmokeTag-${suffix}` });
  const tagTwo = await assignNodeTag(db, { node: ownerAccess, name: `smoketag-${suffix}` });
  const assignedTags = await listNodeTags(db, subtypeDocNodeId);
  check(
    'node tags assign case-insensitively once per workspace',
    tagOne.id === tagTwo.id && assignedTags.length === 1,
    `${assignedTags.length}`,
  );
  const pdfNodeId = fileNodeId(userId, 'pdf', `path:smoke-${suffix}.pdf`);
  await db.insert(nodes).values({
    id: pdfNodeId,
    ownerId: userId,
    workspaceId: workspace.id,
    kind: 'pdf',
    name: `smoke-${suffix}.pdf`,
  });
  const [annotation] = await db
    .insert(pdfAnnotations)
    .values({
      userId,
      workspaceId: workspace.id,
      nodeId: pdfNodeId,
      fileKey: `path:smoke-${suffix}.pdf`,
      page: 1,
      type: 'note',
      rects: [{ x: 0, y: 0, w: 0, h: 0 }],
      text: 'anchored',
    })
    .returning();
  check('pdf annotations FK to the pdf node', annotation?.nodeId === pdfNodeId);
  await refused('pdf annotation with unknown node_id is refused by the FK', () =>
    db.insert(pdfAnnotations).values({
      userId,
      workspaceId: workspace.id,
      nodeId: '01900000-0000-7000-8000-000000000000',
      fileKey: `path:ghost-${suffix}.pdf`,
      page: 1,
      type: 'note',
      rects: [{ x: 0, y: 0, w: 0, h: 0 }],
    }),
  );
  const subtypePolicyRows = await db.execute<{ count: number }>(
    sql`select count(*)::int as count from pg_policies where schemaname = 'app'
      and tablename in ('documents', 'sheets', 'sheet_tabs', 'sheet_cells',
        'node_comments', 'tags', 'node_tags', 'pdf_annotations')`,
  );
  check(
    'subtype/satellite RLS policies installed (13)',
    subtypePolicyRows.rows[0]?.count === 13,
    `${subtypePolicyRows.rows[0]?.count} policies`,
  );
  const entityColumns = await db.execute<{ count: number }>(
    sql`select count(*)::int as count from information_schema.columns
      where table_name = 'search_chunks' and column_name in ('entity_type', 'entity_id')`,
  );
  check('search_chunks polymorphic columns are gone', entityColumns.rows[0]?.count === 0);
  await db.delete(nodes).where(eq(nodes.id, subtypeSheetNodeId));
  const cascadedTabs = await db
    .select({ id: sheetTabs.id })
    .from(sheetTabs)
    .where(eq(sheetTabs.sheetNodeId, subtypeSheetNodeId));
  const cascadedTags = await db
    .select({ tagId: nodeTags.tagId })
    .from(nodeTags)
    .where(eq(nodeTags.nodeId, subtypeDocNodeId));
  check(
    'purging a sheet node cascades subtype tabs; doc tags stay until doc purge',
    cascadedTabs.length === 0 && cascadedTags.length === 1,
  );
  const remainingComments = await db
    .select({ id: nodeComments.id })
    .from(nodeComments)
    .where(eq(nodeComments.nodeId, subtypeDocNodeId));
  const remainingTags = await db.select({ id: tags.id }).from(tags).where(eq(tags.id, tagOne.id));
  check(
    'node comments and tags persist on the live doc node',
    remainingComments.length === 2 && remainingTags.length === 1,
    `${remainingComments.length}`,
  );
  // --- CRDT compaction + version history (§22/§10) against live PG --
  const vhNodeId = crypto.randomUUID();
  await db.insert(nodes).values({
    id: vhNodeId,
    ownerId: userId,
    workspaceId: workspace.id,
    kind: 'document',
    name: `VersionHistory-${suffix}`,
  });
  const vhPayload = (text: string) =>
    JSON.stringify({ title: 'VH', mode: 'rich', content: null, sourceText: text });
  const vhBase = Date.now() - 60 * 60 * 1000;
  await db.transaction(async (tx) => {
    await appendDocUpdate(tx, {
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      payload: vhPayload('alpha'),
      now: new Date(vhBase),
    });
    await appendDocUpdate(tx, {
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      payload: vhPayload('beta'),
      name: 'milestone',
      now: new Date(vhBase + 1000),
    });
    await appendDocUpdate(tx, {
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      payload: vhPayload('gamma'),
      now: new Date(vhBase + 31 * 60 * 1000),
    });
    await appendDocUpdate(tx, {
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      payload: vhPayload('delta'),
      now: new Date(vhBase + 62 * 60 * 1000),
    });
  });
  const vhList = await db.transaction((tx) =>
    listNodeVersions(tx, { kind: 'doc', nodeId: vhNodeId, workspaceId: workspace.id, limit: 2 }),
  );
  check(
    'doc version list is newest-first keyset with named milestone',
    vhList.versions.length === 2 && vhList.versions[0]?.versionNo === 4 && vhList.nextCursor === 3,
  );
  const vhPage2 = await db.transaction((tx) =>
    listNodeVersions(tx, {
      kind: 'doc',
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      limit: 2,
      beforeVersionNo: vhList.nextCursor ?? undefined,
    }),
  );
  check(
    'doc version keyset second page reaches the named version',
    vhPage2.versions.map((v) => v.versionNo).join(',') === '2,1' &&
      vhPage2.versions[0]?.name === 'milestone' &&
      vhPage2.nextCursor === null,
  );
  // --- Write scaling (§19): coalesced append + unlogged staging ---
  const vhCoalesced = await db.transaction((tx) =>
    appendDocUpdate(tx, {
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      payload: vhPayload('epsilon'),
      coalesceMs: 60 * 60 * 1000,
    }),
  );
  check(
    'doc-update coalescing folds an unnamed save inside the window',
    vhCoalesced.appended === false && vhCoalesced.coalesced === true,
  );
  const stagedCount = await stagedBulkInsert(
    db as never,
    {
      table: 'diagrams',
      columns: ['user_id', 'name', 'code'],
      rows: [1, 2, 3].map((n) => ({
        user_id: userId,
        name: `Staged-${suffix}-${n}`,
        code: `graph TD; A${n}-->B`,
      })),
      threshold: 2,
      chunkSize: 2,
    },
    async () => 0,
  );
  const stagedRows = await db
    .select({ name: diagrams.name })
    .from(diagrams)
    .where(eq(diagrams.userId, userId));
  const stageLeft = await db.execute(
    sql`select to_regclass('pg_temp.dockflow_stage_diagrams') as reg`,
  );
  check(
    'unlogged staging lands every row and drops the staging table',
    stagedCount === 3 &&
      [1, 2, 3].every((n) => stagedRows.some((row) => row.name === `Staged-${suffix}-${n}`)) &&
      (stageLeft.rows[0] as { reg: string | null }).reg === null,
  );
  const vhCompact = await db.transaction((tx) =>
    compactDocNode(tx, {
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      policy: {
        updateThreshold: 2,
        byteThreshold: 1_048_576,
        pruneUpdates: false,
        docUpdateCoalesceMs: 0,
      },
    }),
  );
  const vhLoad = await db.transaction((tx) =>
    loadDocSnapshotTail(tx, { nodeId: vhNodeId, tailLimit: 10 }),
  );
  const vhStatus = await db.transaction((tx) => docSnapshotStatus(tx, vhNodeId));
  check(
    'CRDT compaction snapshots state + plaintext, tail loads after it',
    vhCompact.compacted &&
      vhLoad.snapshot?.plaintext === 'delta' &&
      vhLoad.tail.length === 0 &&
      vhStatus.snapshots === 1 &&
      vhStatus.updatesSinceSnapshot === 0,
  );
  await db.transaction(async (tx) => {
    await appendDocUpdate(tx, {
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      payload: vhPayload('epsilon'),
      now: new Date(vhBase + 63 * 60 * 1000),
    });
  });
  const vhRestore = await db.transaction((tx) =>
    restoreDocVersion(tx, {
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      versionNo: 2,
    }),
  );
  check(
    'doc restore records a new named version with the old payload',
    vhRestore.versionNo === 5 && vhRestore.payload === vhPayload('beta'),
  );
  const vhPruneCompact = await db.transaction((tx) =>
    compactDocNode(tx, {
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      policy: {
        updateThreshold: 1,
        byteThreshold: 1_048_576,
        pruneUpdates: true,
        docUpdateCoalesceMs: 0,
      },
      force: true,
    }),
  );
  const vhLoadAfterPrune = await db.transaction((tx) =>
    loadDocSnapshotTail(tx, { nodeId: vhNodeId, tailLimit: 10 }),
  );
  check(
    'opt-in compaction prune removes covered updates, snapshot stays loadable',
    vhPruneCompact.compacted &&
      vhPruneCompact.prunedUpdates >= 5 &&
      vhLoadAfterPrune.snapshot?.plaintext === 'beta' &&
      vhLoadAfterPrune.tail.length === 0,
  );
  const vhPrune = await db.transaction((tx) =>
    pruneNodeVersions(tx, {
      kind: 'doc',
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      keepLatestUnnamed: 1,
    }),
  );
  const vhAfterPrune = await db.transaction((tx) =>
    listNodeVersions(tx, { kind: 'doc', nodeId: vhNodeId, workspaceId: workspace.id, limit: 50 }),
  );
  const vhPruneAgain = await db.transaction((tx) =>
    pruneNodeVersions(tx, {
      kind: 'doc',
      nodeId: vhNodeId,
      workspaceId: workspace.id,
      actorId: userId,
      keepLatestUnnamed: 1,
    }),
  );
  check(
    'doc prune keeps named + newest unnamed, credits bytes, idempotent',
    vhPrune.prunedVersionNos.length > 0 &&
      vhPrune.creditedBytes > 0 &&
      vhAfterPrune.versions.some((v) => v.name === 'milestone') &&
      vhAfterPrune.versions.some((v) => v.name === 'Restored v2') &&
      vhPruneAgain.prunedVersionNos.length === 0,
  );
  const vhFile = await uploadBlob(db, store, {
    userId,
    workspaceId: workspace.id,
    name: `vh-${suffix}.txt`,
    bytes: new TextEncoder().encode(`vh one ${suffix}`),
    versionName: 'first',
  });
  createdShas.push(vhFile.sha256);
  const vhFile2 = await uploadBlob(db, store, {
    userId,
    workspaceId: workspace.id,
    nodeId: vhFile.nodeId,
    bytes: new TextEncoder().encode(`vh two ${suffix}`),
  });
  createdShas.push(vhFile2.sha256);
  const vhFileRestore = await db.transaction((tx) =>
    restoreFileVersion(tx, {
      nodeId: vhFile.nodeId,
      workspaceId: workspace.id,
      actorId: userId,
      versionNo: 1,
    }),
  );
  const vhFileList = await db.transaction((tx) =>
    listNodeVersions(tx, {
      kind: 'file',
      nodeId: vhFile.nodeId,
      workspaceId: workspace.id,
      limit: 50,
    }),
  );
  check(
    'file restore is a new named version pointing at the restored blob',
    vhFileRestore.versionNo === 3 &&
      vhFileRestore.blobSha === vhFile.sha256 &&
      vhFileList.versions[0]?.name === 'Restored v1' &&
      vhFileList.versions.at(-1)?.name === 'first',
  );
  const brinRows = await db.execute(sql`
    select indexname, indexdef from pg_indexes
    where indexname in ('audit_events_created_brin_idx','outbox_events_created_brin_idx','doc_updates_created_brin_idx')`);
  check(
    'BRIN indexes exist on append-only time axes (§6)',
    brinRows.rows.length === 3 &&
      brinRows.rows.every((row) =>
        String((row as { indexdef: string }).indexdef).includes('USING brin'),
      ),
  );

  // --- CAD/git metadata + files FKs (database.md §1, rows 17/19) ----
  const [cadRow] = await db
    .insert(cadDesigns)
    .values({
      userId,
      workspaceId: workspace.id,
      name: `Meta-${suffix}`,
      document: {
        version: 1,
        units: 'mm',
        features: [{}, {}],
        bbox: { min: [0, 0, 0], max: [10, 5, 2] },
        documentMeta: { project: 'Smoke', folder: 'Parts', settings: { displayUnit: 'cm' } },
      },
    })
    .returning();
  if (!cadRow) throw new Error('cad design seed failed');
  await syncNodeIdentity(db, {
    ownerId: userId,
    kind: 'cad',
    sourceId: cadRow.id,
    name: cadRow.name,
    workspaceId: workspace.id,
  });
  const cadNodeId = await syncCadProject(db, {
    ownerId: userId,
    cadDesignId: cadRow.id,
    document: cadRow.document,
  });
  const [cadProject] = await db.select().from(cadProjects).where(eq(cadProjects.nodeId, cadNodeId));
  check(
    'cad_projects extracts units/project/bbox on save (row 17)',
    cadProject?.units === 'cm' &&
      cadProject.project === 'Smoke' &&
      cadProject.featureCount === 2 &&
      cadProject.bboxMaxX === 10,
    `${cadProject?.units}/${cadProject?.project}/${cadProject?.featureCount}`,
  );
  const mirrorOid = 'a'.repeat(40);
  await syncGitRepoMirror(db, {
    ownerId: userId,
    repos: [
      {
        repoId: `local:smoke-${suffix}`,
        label: `smoke-${suffix}`,
        storagePath: `/tmp/smoke-${suffix}`,
        githubFullName: null,
        defaultBranch: 'dev',
        headOid: mirrorOid,
        refs: [{ name: 'refs/heads/dev', oid: mirrorOid, kind: 'branch' }],
      },
    ],
  });
  const [mirrored] = await db
    .select()
    .from(gitRepos)
    .where(eq(gitRepos.repoId, `local:smoke-${suffix}`));
  const mirroredRefs = mirrored
    ? await db.select().from(gitRefs).where(eq(gitRefs.repoNodeId, mirrored.nodeId))
    : [];
  check(
    'git_repos/git_refs mirror the repo scan (row 17)',
    mirrored?.headOid === mirrorOid &&
      mirroredRefs.length === 1 &&
      mirroredRefs[0]?.name === 'refs/heads/dev',
    `${mirrored?.repoId} refs=${mirroredRefs.length}`,
  );
  await syncGitRepoMirror(db, { ownerId: userId, repos: [] });
  const pruned = await db
    .select()
    .from(gitRepos)
    .where(eq(gitRepos.repoId, `local:smoke-${suffix}`));
  check('git mirror prunes repos the scan no longer sees', pruned.length === 0);
  let fileFkRefused = false;
  try {
    await db.insert(fileVersions).values({
      nodeId: crypto.randomUUID(),
      workspaceId: workspace.id,
      versionNo: 1,
      blobSha: 'f'.repeat(64),
      createdBy: userId,
    });
  } catch {
    fileFkRefused = true;
  }
  check('file_versions refuses a version for a missing node (row 19)', fileFkRefused);
  const metadataPolicies = await db.execute<{ count: number }>(
    sql`select count(*)::int as count from pg_policies where schemaname = 'app'
      and tablename in ('cad_projects', 'git_repos', 'git_refs')`,
  );
  check(
    'cad/git metadata RLS policies installed (3)',
    metadataPolicies.rows[0]?.count === 3,
    `${metadataPolicies.rows[0]?.count} policies`,
  );
  // --- Node comments + tags (database.md §1, migration 0067) -------
  // The single permission check: owner resolves owner, a commenter
  // share on the folder resolves commenter on the child (inherited),
  // and a stranger resolves nothing.
  const ownerCapability = await resolveNodeCapability(db, {
    nodeId: shareChild.id,
    userId,
  });
  const strangerCapability = await resolveNodeCapability(db, {
    nodeId: shareChild.id,
    userId: `stranger-${suffix}`,
  });
  const commentGrant = await grantNodeShare(db, {
    nodeId: shareFolder.id,
    workspaceId: workspace.id,
    subjectUserId: otherId,
    role: 'commenter',
    grantedBy: userId,
  });
  const commenterCapability = await requireNodeCapability(db, {
    nodeId: shareChild.id,
    userId: otherId,
    action: 'comment',
  });
  const commenterTagAttempt = await requireNodeCapability(db, {
    nodeId: shareChild.id,
    userId: otherId,
    action: 'tag',
  });
  check(
    'single permission check: owner/commenter-share/stranger resolve exactly',
    ownerCapability?.capability === 'owner' &&
      commenterCapability?.capability === 'commenter' &&
      commenterTagAttempt === null &&
      strangerCapability?.capability === null,
    `${ownerCapability?.capability}/${commenterCapability?.capability}/${strangerCapability?.capability}`,
  );
  const rootComment = await createNodeComment(db, {
    nodeId: shareChild.id,
    workspaceId: workspace.id,
    authorId: otherId,
    body: '  First thread  ',
  });
  const replyComment = await createNodeComment(db, {
    nodeId: shareChild.id,
    workspaceId: workspace.id,
    authorId: userId,
    body: 'Reply',
    parentCommentId: rootComment.id,
  });
  await refused('reply parented on another node is refused', () =>
    createNodeComment(db, {
      nodeId: shareFolder.id,
      workspaceId: workspace.id,
      authorId: userId,
      body: 'cross-node reply',
      parentCommentId: rootComment.id,
    }),
  );
  const edited = await editNodeComment(db, {
    commentId: rootComment.id,
    nodeId: shareChild.id,
    authorId: otherId,
    body: 'First thread (edited)',
  });
  const foreignEdit = await editNodeComment(db, {
    commentId: rootComment.id,
    nodeId: shareChild.id,
    authorId: userId,
    body: 'hijack',
  });
  const resolvedComment = await setNodeCommentResolved(db, {
    commentId: rootComment.id,
    nodeId: shareChild.id,
    userId,
    resolved: true,
  });
  const thread = await listNodeComments(db, shareChild.id);
  check(
    'comments thread, edit author-only, resolve, and list in order',
    rootComment.body === 'First thread' &&
      replyComment.parentCommentId === rootComment.id &&
      edited?.body === 'First thread (edited)' &&
      foreignEdit === null &&
      resolvedComment?.resolvedAt !== null &&
      resolvedComment?.resolvedBy === userId &&
      thread.length === 2 &&
      thread[0]?.id === rootComment.id,
    `${thread.length} comments`,
  );
  await refused('empty comment body is refused by CHECK', () =>
    db.insert(nodeComments).values({
      nodeId: shareChild.id,
      workspaceId: workspace.id,
      authorId: userId,
      body: '   ',
    }),
  );
  const deletedReply = await deleteNodeComment(db, {
    commentId: replyComment.id,
    nodeId: shareChild.id,
    userId: otherId,
    moderate: false,
  });
  const moderatedReply = await deleteNodeComment(db, {
    commentId: replyComment.id,
    nodeId: shareChild.id,
    userId,
    moderate: true,
  });
  const threadAfterDelete = await listNodeComments(db, shareChild.id);
  check(
    'comment soft-delete is author-or-moderator and leaves the thread',
    deletedReply === false && moderatedReply === true && threadAfterDelete.length === 1,
  );
  const urgentTag = await ensureTag(db, {
    workspaceId: workspace.id,
    name: '  URGENT ',
    color: '#FF0000',
    createdBy: userId,
  });
  const urgentAgain = await ensureTag(db, {
    workspaceId: workspace.id,
    name: 'urgent',
    createdBy: userId,
  });
  await tagNode(db, {
    nodeId: shareChild.id,
    workspaceId: workspace.id,
    tagId: urgentTag.id,
    addedBy: userId,
  });
  const foreignTag = await ensureTag(db, {
    workspaceId: otherWorkspace.id,
    name: 'foreign',
    createdBy: otherId,
  });
  await refused('tag from another workspace applies to nothing', () =>
    tagNode(db, {
      nodeId: shareChild.id,
      workspaceId: workspace.id,
      tagId: foreignTag.id,
      addedBy: userId,
    }),
  );
  const nodeTagRows = await listNodeTags(db, shareChild.id);
  const workspaceTagRows = await listWorkspaceTags(db, workspace.id);
  check(
    'tags canonicalise, ensure converges, node join is idempotent',
    urgentTag.name === 'urgent' &&
      urgentTag.color === '#ff0000' &&
      urgentAgain.id === urgentTag.id &&
      nodeTagRows.length === 1 &&
      nodeTagRows[0]?.name === 'urgent' &&
      workspaceTagRows.find((row) => row.id === urgentTag.id)?.nodeCount === 1,
    `${nodeTagRows.length} node tags`,
  );
  await refused('non-canonical tag name is refused by CHECK', () =>
    db.insert(tags).values({ workspaceId: workspace.id, name: 'Shouty', createdBy: userId }),
  );
  const untagged = await untagNode(db, {
    nodeId: shareChild.id,
    workspaceId: workspace.id,
    tagId: urgentTag.id,
  });
  await tagNode(db, {
    nodeId: shareChild.id,
    workspaceId: workspace.id,
    tagId: urgentTag.id,
    addedBy: userId,
  });
  const tagDeleted = await deleteTag(db, { tagId: urgentTag.id, workspaceId: workspace.id });
  const tagsAfterDelete = await listNodeTags(db, shareChild.id);
  const recreatedTag = await ensureTag(db, {
    workspaceId: workspace.id,
    name: 'urgent',
    createdBy: userId,
  });
  check(
    'untag, tag soft-delete frees the name for a fresh definition',
    untagged === true &&
      tagDeleted === true &&
      tagsAfterDelete.length === 0 &&
      recreatedTag.id !== urgentTag.id,
  );
  if (commentGrant) {
    await revokeNodeShare(db, { shareId: commentGrant.id, workspaceId: workspace.id });
  }
  const afterCommentRevoke = await resolveNodeCapability(db, {
    nodeId: shareChild.id,
    userId: otherId,
  });
  check(
    'revoked commenter share resolves to no capability at once',
    afterCommentRevoke?.capability === null,
  );
  const commentTagPolicies = await db.execute<{ count: number }>(
    sql`select count(*)::int as count from pg_policies where schemaname = 'app'
      and tablename in ('node_comments', 'tags', 'node_tags')`,
  );
  check(
    'node comments/tags RLS policies installed (8)',
    commentTagPolicies.rows[0]?.count === 8,
    `${commentTagPolicies.rows[0]?.count} policies`,
  );
  // Node purge cascades comments and tag joins with the identity row.
  const [cascadeNode] = await db
    .insert(nodes)
    .values({
      ownerId: userId,
      workspaceId: workspace.id,
      kind: 'document',
      name: `Cascade ${suffix}`,
    })
    .returning();
  if (!cascadeNode) throw new Error('cascade node seed failed');
  await createNodeComment(db, {
    nodeId: cascadeNode.id,
    workspaceId: workspace.id,
    authorId: userId,
    body: 'cascade me',
  });
  await tagNode(db, {
    nodeId: cascadeNode.id,
    workspaceId: workspace.id,
    tagId: recreatedTag.id,
    addedBy: userId,
  });
  await db.delete(nodes).where(eq(nodes.id, cascadeNode.id));
  const cascadeComments = await db
    .select()
    .from(nodeComments)
    .where(eq(nodeComments.nodeId, cascadeNode.id));
  const cascadeJoins = await db.select().from(nodeTags).where(eq(nodeTags.nodeId, cascadeNode.id));
  check(
    'deleting a node cascades its comments and tag joins',
    cascadeComments.length === 0 && cascadeJoins.length === 0,
  );

  // --- Observability snapshot (database.md §21) against live PG -----
  await db.execute(sql`create extension if not exists pg_stat_statements`).catch(() => undefined);
  const snapshot = await collectDbObservability({
    query: async (text) => {
      const result = await db.execute(sql.raw(text));
      return { rows: result.rows as Array<Record<string, unknown>> };
    },
    pool: { total: 1, idle: 1, waiting: 0 },
  });
  check(
    'observability snapshot reads live connections/cache/autovacuum facts',
    snapshot.connections >= 1 &&
      snapshot.maxConnections > 0 &&
      snapshot.cacheHitRatio > 0 &&
      snapshot.autovacuumLaggingTables >= 0 &&
      snapshot.databaseBytes > 0 &&
      snapshot.indexBloatEstimated &&
      snapshot.bloatedIndexes >= 0,
    `conn=${snapshot.connections}/${snapshot.maxConnections} cache=${snapshot.cacheHitRatio.toFixed(3)} lagging=${snapshot.autovacuumLaggingTables} bloatedIdx=${snapshot.bloatedIndexes}/${snapshot.indexBloatBytes}B`,
  );
  check(
    'observability reports job queue depth and dead letters',
    snapshot.jobsPending >= 1 && snapshot.jobsDeadLettered >= 1 && snapshot.jobsRunning >= 0,
    `pending=${snapshot.jobsPending} running=${snapshot.jobsRunning} dead=${snapshot.jobsDeadLettered} oldestDue=${snapshot.jobsOldestDueSeconds}`,
  );
  const preload = await db.execute<{ setting: string }>(
    sql`select setting from pg_settings where name = 'shared_preload_libraries'`,
  );
  const preloaded = (preload.rows[0]?.setting ?? '').includes('pg_stat_statements');
  check(
    preloaded
      ? 'pg_stat_statements preloaded and ranked by total exec time'
      : 'pg_stat_statements absent raises the preload alert',
    preloaded
      ? snapshot.pgStatStatements && snapshot.topStatements.length > 0
      : snapshot.alerts.includes('pg_stat_statements not enabled (shared_preload_libraries)'),
    preload.rows[0]?.setting,
  );
  // --- Browser keyset pagination (database.md §22) -------------------
  // history (last_visited_at, id), downloads (created_at, id) and
  // bookmarks (sort_order asc, id desc), limit+1 probe: walking
  // pages covers every row once in
  // stable order (equal timestamps tie-break on id), an exact
  // page-size result and a cursor at the end both close with a
  // null nextCursor, and another user's rows never leak in.
  const keysetBase = Date.parse('2026-12-30T00:00:00Z');
  const historySeed = [0, 1, 2, 2, 3, 4, 4].map((hours, i) => ({
    userId,
    url: `https://keyset-${suffix}.invalid/${i}`,
    title: `keyset ${i}`,
    lastVisitedAt: new Date(keysetBase + hours * 3_600_000),
  }));
  const seededHistory = await db.insert(browserHistory).values(historySeed).returning();
  await db.insert(browserHistory).values({
    userId: otherId,
    url: `https://keyset-other-${suffix}.invalid/`,
    title: 'other',
    lastVisitedAt: new Date(keysetBase + 9 * 3_600_000),
  });
  const expectedHistory = [...seededHistory]
    .sort((a, b) => b.lastVisitedAt.getTime() - a.lastVisitedAt.getTime() || b.id - a.id)
    .map((row) => row.id);
  const walkedHistory: number[] = [];
  let historyCursor: string | undefined;
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await listBrowserHistory(db, userId, { cursor: historyCursor, limit: 3 });
    walkedHistory.push(...page.items.map((row) => row.id));
    if (!page.nextCursor) break;
    historyCursor = page.nextCursor;
  }
  check(
    'browser history keyset walk: every row once, stable (last_visited_at,id) order',
    JSON.stringify(walkedHistory) === JSON.stringify(expectedHistory),
    walkedHistory.join(','),
  );
  const exactHistory = await listBrowserHistory(db, userId, { limit: seededHistory.length });
  check(
    'browser history exact page size closes with null nextCursor',
    exactHistory.items.length === seededHistory.length && exactHistory.nextCursor === null,
  );
  const searchedHistory = await listBrowserHistory(db, userId, {
    query: 'keyset 3',
    limit: 3,
  });
  check(
    'browser history search narrows before paging',
    searchedHistory.items.length === 1 && searchedHistory.nextCursor === null,
  );
  const seededDownloads = await db
    .insert(browserDownloads)
    .values(
      [0, 1, 1, 2].map((hours, i) => ({
        userId,
        url: `https://keyset-${suffix}.invalid/file-${i}`,
        filename: `file-${i}.bin`,
        path: `downloads/keyset-${suffix}-${i}.bin`,
        status: 'complete',
        createdAt: new Date(keysetBase + hours * 3_600_000),
      })),
    )
    .returning();
  const expectedDownloads = [...seededDownloads]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id)
    .map((row) => row.id);
  const firstDownloads = await listBrowserDownloads(db, userId, { limit: 3 });
  const secondDownloads = await listBrowserDownloads(db, userId, {
    cursor: firstDownloads.nextCursor ?? undefined,
    limit: 3,
  });
  check(
    'browser downloads keyset pages: no overlap, no gap',
    JSON.stringify([
      ...firstDownloads.items.map((row) => row.id),
      ...secondDownloads.items.map((row) => row.id),
    ]) === JSON.stringify(expectedDownloads) && secondDownloads.nextCursor === null,
  );
  const emptyDownloads = await listBrowserDownloads(db, otherId, { limit: 3 });
  check(
    'browser downloads empty list returns empty items + null nextCursor',
    emptyDownloads.items.length === 0 && emptyDownloads.nextCursor === null,
  );
  // Bookmarks page on (sort_order asc, id desc): equal sort_order
  // values (default 0 included) tie-break on id desc, walking
  // covers every row once, exact page size and another user's
  // empty list both close with a null nextCursor.
  const seededBookmarks = await db
    .insert(browserBookmarks)
    .values(
      [0, 0, -1, 2, 0, 2, -1].map((sortOrder, i) => ({
        userId,
        url: `https://keyset-${suffix}.invalid/bookmark-${i}`,
        title: `keyset bookmark ${i}`,
        sortOrder,
      })),
    )
    .returning();
  await db.insert(browserBookmarks).values({
    userId: otherId,
    url: `https://keyset-other-${suffix}.invalid/bookmark`,
    title: 'other',
    sortOrder: -5,
  });
  const expectedBookmarks = [...seededBookmarks]
    .sort((a, b) => a.sortOrder - b.sortOrder || b.id - a.id)
    .map((row) => row.id);
  const walkedBookmarks: number[] = [];
  let bookmarkCursor: string | undefined;
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await listBrowserBookmarks(db, userId, { cursor: bookmarkCursor, limit: 3 });
    walkedBookmarks.push(...page.items.map((row) => row.id));
    if (!page.nextCursor) break;
    bookmarkCursor = page.nextCursor;
  }
  check(
    'browser bookmarks keyset walk: every row once, stable (sort_order,id) order',
    JSON.stringify(walkedBookmarks) === JSON.stringify(expectedBookmarks),
    walkedBookmarks.join(','),
  );
  const exactBookmarks = await listBrowserBookmarks(db, userId, { limit: seededBookmarks.length });
  check(
    'browser bookmarks exact page size closes with null nextCursor',
    exactBookmarks.items.length === seededBookmarks.length && exactBookmarks.nextCursor === null,
  );
  let malformedBookmarkCursor = '';
  try {
    await listBrowserBookmarks(db, userId, { cursor: 'not-a-cursor', limit: 3 });
  } catch (error) {
    malformedBookmarkCursor = error instanceof Error ? error.message : String(error);
  }
  check(
    'browser bookmarks malformed cursor fails closed',
    malformedBookmarkCursor === 'Invalid pagination cursor',
    malformedBookmarkCursor,
  );
  // Clipboard page on (pinned, updated_at, id) desc: pinned rows
  // first even when older, equal updated_at tie-breaks on id,
  // the byte bound cuts a page before the row limit and the
  // cursor resumes at the cut row.
  const clipSeed: [boolean, number][] = [
    [true, 8],
    [true, 1],
    [true, 1],
    [false, 9],
    [false, 6],
    [false, 6],
    [false, 5],
  ];
  const seededClips = await db
    .insert(clipboardItems)
    .values(
      clipSeed.map(([pinned, hours], i) => ({
        userId,
        kind: 'text',
        text: `keyset clip ${i} ${'x'.repeat(20)}`,
        preview: `keyset clip ${i}`,
        pinned,
        hash: `keyset-clip-${suffix}-${i}`,
        createdAt: new Date(keysetBase + hours * 3_600_000),
        updatedAt: new Date(keysetBase + hours * 3_600_000),
      })),
    )
    .returning();
  await db.insert(clipboardItems).values({
    userId: otherId,
    kind: 'text',
    text: 'other clip',
    preview: 'other clip',
    pinned: true,
    hash: `keyset-clip-other-${suffix}`,
    updatedAt: new Date(keysetBase + 10 * 3_600_000),
  });
  const expectedClips = [...seededClips]
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.updatedAt.getTime() - a.updatedAt.getTime() ||
        b.id - a.id,
    )
    .map((row) => row.id);
  const walkedClips: number[] = [];
  let clipCursor: string | undefined;
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await listClipboardItems(db, userId, { cursor: clipCursor, limit: 2 });
    walkedClips.push(...page.items.map((row) => row.id));
    if (!page.nextCursor) break;
    clipCursor = page.nextCursor;
  }
  check(
    'clipboard keyset walk: every row once, pinned-first (pinned,updated_at,id) order',
    JSON.stringify(walkedClips) === JSON.stringify(expectedClips),
    walkedClips.join(','),
  );
  const exactClips = await listClipboardItems(db, userId, { limit: seededClips.length });
  check(
    'clipboard exact page size closes with null nextCursor',
    exactClips.items.length === seededClips.length && exactClips.nextCursor === null,
  );
  // ~34-byte texts, 70-byte cap: two rows per page despite limit 500.
  const byteWalked: number[] = [];
  let byteCursor: string | undefined;
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await listClipboardItems(db, userId, {
      cursor: byteCursor,
      limit: 500,
      maxBytes: 70,
    });
    byteWalked.push(...page.items.map((row) => row.id));
    if (!page.nextCursor) break;
    byteCursor = page.nextCursor;
  }
  check(
    'clipboard byte bound cuts pages and cursor resumes at the cut row',
    JSON.stringify(byteWalked) === JSON.stringify(expectedClips),
    byteWalked.join(','),
  );
  const searchedClips = await listClipboardItems(db, userId, { query: 'keyset clip 4' });
  check(
    'clipboard search narrows before paging',
    searchedClips.items.length === 1 && searchedClips.nextCursor === null,
  );
  let malformedClipCursor = '';
  try {
    await listClipboardItems(db, userId, { cursor: 'not-a-cursor', limit: 2 });
  } catch (error) {
    malformedClipCursor = error instanceof Error ? error.message : String(error);
  }
  check(
    'clipboard malformed cursor fails closed',
    malformedClipCursor === 'Invalid pagination cursor',
    malformedClipCursor,
  );
  const creatorId = `dbwiring-creator-${suffix}`;
  // Creator lists (§22): (updated_at, id) desc keyset with
  // trashed identity rows anti-joined in SQL before paging.
  // The SQL identity twin must equal the JS derivation.
  const twinRows = await db.execute(
    sql`select dockflow_legacy_node_id(${creatorId}, 'diagram', 42) as id`,
  );
  check(
    'dockflow_legacy_node_id matches legacyNodeId',
    (twinRows.rows[0] as { id: string }).id === legacyNodeId(creatorId, 'diagram', 42),
  );
  await db.insert(user).values({
    id: creatorId,
    name: 'DB Creator',
    email: `${creatorId}@test.invalid`,
    emailVerified: true,
  });
  const creatorCtx = {
    session: { user: { id: creatorId, email: 'creator@example.com' } },
    headers: new Headers(),
  } as never;
  const walkCreator = async (
    list: (input: {
      cursor?: string | undefined;
      limit: number;
    }) => Promise<{ items: { id?: number; fileKey?: string }[]; nextCursor: string | null }>,
  ) => {
    const seen: (number | string)[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 10; guard += 1) {
      const page = await list({ cursor, limit: 2 });
      seen.push(...page.items.map((item) => item.id ?? item.fileKey ?? 0));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    return seen;
  };
  // Diagrams: equal updated_at pair, one trashed mid-order,
  // one other-owner row newest of all.
  const diagramSeed = [9, 6, 6, 6, 5, 1];
  const seededDiagrams = await db
    .insert(diagrams)
    .values(
      diagramSeed.map((hours, i) => ({
        userId: creatorId,
        name: `keyset diagram ${i}`,
        code: 'graph TD',
        updatedAt: new Date(keysetBase + hours * 3_600_000),
      })),
    )
    .returning();
  await db.insert(diagrams).values({
    userId: otherId,
    name: 'other diagram',
    code: 'graph TD',
    updatedAt: new Date(keysetBase + 10 * 3_600_000),
  });
  await trashNodeIdentity(db, {
    ownerId: creatorId,
    kind: 'diagram',
    sourceId: seededDiagrams[2]!.id,
    name: seededDiagrams[2]!.name,
  });
  const expectedDiagrams = seededDiagrams
    .filter((row) => row.id !== seededDiagrams[2]!.id)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime() || b.id - a.id)
    .map((row) => row.id);
  const walkedDiagrams = await walkCreator((input) =>
    diagramsRouter.createCaller(creatorCtx).list(input),
  );
  check(
    'creator diagrams walk: trashed excluded in SQL, every live row once',
    JSON.stringify(walkedDiagrams) === JSON.stringify(expectedDiagrams),
    walkedDiagrams.join(','),
  );
  const exactDiagrams = await diagramsRouter
    .createCaller(creatorCtx)
    .list({ limit: expectedDiagrams.length });
  check(
    'creator diagrams exact page size closes with null nextCursor',
    exactDiagrams.items.length === expectedDiagrams.length && exactDiagrams.nextCursor === null,
  );
  let malformedCreatorCursor = '';
  try {
    await diagramsRouter.createCaller(creatorCtx).list({ cursor: 'not-a-cursor', limit: 2 });
  } catch (error) {
    malformedCreatorCursor = error instanceof Error ? error.message : String(error);
  }
  check(
    'creator malformed cursor fails closed',
    malformedCreatorCursor.includes('Invalid pagination cursor'),
    malformedCreatorCursor,
  );
  // Slide: pinned deck older than every unpinned deck still
  // leads; the walk crosses the pinned transition once.
  const slideSeed: [boolean, number][] = [
    [true, 1],
    [false, 9],
    [false, 6],
    [false, 6],
  ];
  const seededSlides = await db
    .insert(presentations)
    .values(
      slideSeed.map(([pinned, hours], i) => ({
        userId: creatorId,
        name: `keyset deck ${i}`,
        deck: { ...blankDeck(), pinned },
        updatedAt: new Date(keysetBase + hours * 3_600_000),
      })),
    )
    .returning();
  const expectedSlides = [...seededSlides]
    .sort(
      (a, b) =>
        Number((b.deck as { pinned: boolean }).pinned) -
          Number((a.deck as { pinned: boolean }).pinned) ||
        b.updatedAt.getTime() - a.updatedAt.getTime() ||
        b.id - a.id,
    )
    .map((row) => row.id);
  const walkedSlides = await walkCreator((input) =>
    presentationsRouter.createCaller(creatorCtx).list(input),
  );
  check(
    'creator slide walk: pinned-first across pages',
    JSON.stringify(walkedSlides) === JSON.stringify(expectedSlides),
    walkedSlides.join(','),
  );
  // CAD: recovery/version/collab hidden rows, meta-trashed
  // and node-trashed designs all excluded before paging.
  const cadSeed: [string, number, string | undefined][] = [
    ['keyset cad a', 9, undefined],
    ['__recovery__:1', 8, undefined],
    ['keyset cad b', 6, undefined],
    ['__version__:1:2', 6, undefined],
    ['keyset cad trashed meta', 6, '2026-12-30T00:00:00.000Z'],
    ['__collab__:1', 5, undefined],
    ['keyset cad c', 1, undefined],
  ];
  const seededCad = await db
    .insert(cadDesigns)
    .values(
      cadSeed.map(([name, hours, trashedAt]) => ({
        userId: creatorId,
        name,
        document: {
          version: 1,
          units: 'mm',
          features: [],
          ...(trashedAt ? { documentMeta: { trashedAt } } : {}),
        },
        updatedAt: new Date(keysetBase + hours * 3_600_000),
      })),
    )
    .returning();
  await trashNodeIdentity(db, {
    ownerId: creatorId,
    kind: 'cad',
    sourceId: seededCad[6]!.id,
    name: seededCad[6]!.name,
  });
  const walkedCad = await walkCreator((input) => cadRouter.createCaller(creatorCtx).list(input));
  check(
    'creator cad walk: hidden, meta-trashed and node-trashed excluded in SQL',
    JSON.stringify(walkedCad) === JSON.stringify([seededCad[0]!.id, seededCad[2]!.id]),
    walkedCad.join(','),
  );
  // Document: default page stays 100, walk covers the rest.
  const seededDocs = await db
    .insert(documentStates)
    .values(
      [9, 6, 6, 1].map((hours, i) => ({
        userId: creatorId,
        fileKey: `untitled:keyset-${suffix}-${i}`,
        title: `keyset doc ${i}`,
        mode: 'wysiwyg',
        updatedAt: new Date(keysetBase + hours * 3_600_000),
      })),
    )
    .returning();
  await trashNodeIdentity(db, {
    ownerId: creatorId,
    kind: 'document',
    sourceId: seededDocs[1]!.id,
    name: seededDocs[1]!.title,
  });
  const walkedDocs = await walkCreator((input) =>
    documentRouter.createCaller(creatorCtx).state.list(input),
  );
  check(
    'creator document walk: trashed excluded, fileKeys in order',
    JSON.stringify(walkedDocs) ===
      JSON.stringify([seededDocs[0]!.fileKey, seededDocs[2]!.fileKey, seededDocs[3]!.fileKey]),
    walkedDocs.join(','),
  );
  // Sheet/illustrator/blender share the helper; one live
  // walk each proves the family wiring and kind anti-join.
  const seededSheets = await db
    .insert(sheetWorkbooks)
    .values(
      [9, 6, 1].map((hours, i) => ({
        userId: creatorId,
        name: `keyset sheet ${i}`,
        workbook: {},
        updatedAt: new Date(keysetBase + hours * 3_600_000),
      })),
    )
    .returning();
  await trashNodeIdentity(db, {
    ownerId: creatorId,
    kind: 'sheet',
    sourceId: seededSheets[0]!.id,
    name: seededSheets[0]!.name,
  });
  const walkedSheets = await walkCreator((input) =>
    sheetRouter.createCaller(creatorCtx).list(input),
  );
  check(
    'creator sheet walk: trashed newest excluded, page stays full',
    JSON.stringify(walkedSheets) === JSON.stringify([seededSheets[1]!.id, seededSheets[2]!.id]),
    walkedSheets.join(','),
  );
  const seededVectors = await db
    .insert(illustratorDocuments)
    .values(
      [9, 6, 1].map((hours, i) => ({
        userId: creatorId,
        name: `keyset vector ${i}`,
        document: {},
        updatedAt: new Date(keysetBase + hours * 3_600_000),
      })),
    )
    .returning();
  await trashNodeIdentity(db, {
    ownerId: creatorId,
    kind: 'vector',
    sourceId: seededVectors[1]!.id,
    name: seededVectors[1]!.name,
  });
  const walkedVectors = await walkCreator((input) =>
    illustratorRouter.createCaller(creatorCtx).list(input),
  );
  check(
    'creator illustrator walk: trashed excluded in SQL',
    JSON.stringify(walkedVectors) === JSON.stringify([seededVectors[0]!.id, seededVectors[2]!.id]),
    walkedVectors.join(','),
  );
  const seededScenes = await db
    .insert(blenderScenes)
    .values(
      [9, 6, 1].map((hours, i) => ({
        userId: creatorId,
        name: `keyset scene ${i}`,
        document: { objects: [] },
        updatedAt: new Date(keysetBase + hours * 3_600_000),
      })),
    )
    .returning();
  await trashNodeIdentity(db, {
    ownerId: creatorId,
    kind: 'blender',
    sourceId: seededScenes[2]!.id,
    name: seededScenes[2]!.name,
  });
  const walkedScenes = await walkCreator((input) =>
    blenderRouter.createCaller(creatorCtx).list(input),
  );
  check(
    'creator blender walk: trashed excluded in SQL',
    JSON.stringify(walkedScenes) === JSON.stringify([seededScenes[0]!.id, seededScenes[1]!.id]),
    walkedScenes.join(','),
  );
  // Profiles + database connections (§22): name-ordered keysets.
  // Connections page (name, id) asc — equal names tie-break on
  // id, the other account's row never enters a page.
  const seededConnections = await db
    .insert(dbConnections)
    .values(
      ['beta', 'alpha', 'alpha', 'gamma', 'alpha'].map((name) => ({
        userId: creatorId,
        name,
        engine: 'postgres',
      })),
    )
    .returning();
  await db.insert(dbConnections).values({ userId: otherId, name: 'alpha', engine: 'postgres' });
  const expectedConnections = [...seededConnections]
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id - b.id))
    .map((row) => row.id);
  const walkedConnections: number[] = [];
  let connectionCursor: string | undefined;
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await databaseRouter
      .createCaller(creatorCtx)
      .connections.list({ cursor: connectionCursor, limit: 2 });
    walkedConnections.push(...page.items.map((row) => row.id));
    if (!page.nextCursor) break;
    connectionCursor = page.nextCursor;
  }
  check(
    'db connections keyset walk: every row once, (name,id) asc, owner-scoped',
    JSON.stringify(walkedConnections) === JSON.stringify(expectedConnections),
    walkedConnections.join(','),
  );
  const exactConnections = await databaseRouter
    .createCaller(creatorCtx)
    .connections.list({ limit: seededConnections.length });
  check(
    'db connections exact page size closes with null nextCursor',
    exactConnections.items.length === seededConnections.length &&
      exactConnections.nextCursor === null,
  );
  let malformedConnectionCursor = '';
  try {
    await databaseRouter.createCaller(creatorCtx).connections.list({ cursor: 'not-a-cursor' });
  } catch (error) {
    malformedConnectionCursor = error instanceof Error ? error.message : String(error);
  }
  check(
    'db connections malformed cursor fails closed',
    malformedConnectionCursor === 'Invalid pagination cursor',
    malformedConnectionCursor,
  );
  // Profiles page in folder-name order; a hand-dropped invalid
  // folder between valid ones is excluded before paging.
  const profileIds = ['delta', 'alpha', 'charlie', 'bravo', 'echo'];
  await profilesRouter.createCaller(creatorCtx).sync({
    profiles: profileIds.map((id) => ({
      manifest: { id, label: id, stack: [] },
      layers: {
        layout: {},
        color: {},
        'ui-icons': {},
        'file-icons': {},
        'context-menu': {},
        keybindings: {},
        video: {},
      },
    })),
  });
  const profileBase = path.join(process.cwd(), '.data', 'user-profiles', creatorId);
  await mkdir(path.join(profileBase, 'bravo-invalid'), { recursive: true });
  const walkedProfiles: string[] = [];
  let profileCursor: string | undefined;
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await profilesRouter
      .createCaller(creatorCtx)
      .list({ cursor: profileCursor, limit: 2 });
    walkedProfiles.push(...page.items.map((item) => (item.manifest as { id: string }).id));
    if (!page.nextCursor) break;
    profileCursor = page.nextCursor;
  }
  check(
    'profiles keyset walk: every profile once, folder-name order, invalid excluded',
    JSON.stringify(walkedProfiles) ===
      JSON.stringify(['alpha', 'bravo', 'charlie', 'delta', 'echo']),
    walkedProfiles.join(','),
  );
  const exactProfiles = await profilesRouter
    .createCaller(creatorCtx)
    .list({ limit: profileIds.length });
  check(
    'profiles exact page size closes with null nextCursor',
    exactProfiles.items.length === profileIds.length && exactProfiles.nextCursor === null,
  );
  let malformedProfileCursor = '';
  try {
    await profilesRouter.createCaller(creatorCtx).list({ cursor: 'not-a-cursor' });
  } catch (error) {
    malformedProfileCursor = error instanceof Error ? error.message : String(error);
  }
  check(
    'profiles malformed cursor fails closed',
    malformedProfileCursor === 'Invalid pagination cursor',
    malformedProfileCursor,
  );
  await rm(profileBase, { recursive: true, force: true });
  // Keychain items/shares + pdf annotations (§22): title,
  // (created_at, id) desc and (page, created_at, id) keysets.
  // Equal titles/timestamps tie-break on id; the other
  // account's rows and other-file annotations never enter a
  // page; share rows keep their redaction (no token hash, no
  // ciphertext).
  const vaultId = crypto.randomUUID();
  await db.insert(keychainVaults).values({
    id: vaultId,
    userId: creatorId,
    kdfSalt: 'c2FsdA==',
    kdfParams: { algorithm: 'argon2id', t: 3, m: 65536, p: 1, dkLen: 32, version: 1 },
    wrappedKey: 'd3JhcA==',
    recoverySalt: 'cmVj',
    recoveryWrappedKey: 'cmVjd3JhcA==',
  });
  const itemIds = Array.from({ length: 6 }, () => crypto.randomUUID());
  const itemTitles = ['beta', 'alpha', 'alpha', 'gamma', 'alpha'];
  await db.insert(keychainItems).values(
    itemTitles.map((title, index) => ({
      id: itemIds[index]!,
      vaultId,
      userId: creatorId,
      type: 'login',
      title,
      encryptedPayload: 'AAAA',
      ...(index === 2 ? { trashedAt: new Date() } : {}),
    })),
  );
  const otherVaultId = crypto.randomUUID();
  await db.insert(keychainVaults).values({
    id: otherVaultId,
    userId: otherId,
    kdfSalt: 'c2FsdA==',
    kdfParams: { algorithm: 'argon2id', t: 3, m: 65536, p: 1, dkLen: 32, version: 1 },
    wrappedKey: 'd3JhcA==',
    recoverySalt: 'cmVj',
    recoveryWrappedKey: 'cmVjd3JhcA==',
  });
  await db.insert(keychainItems).values({
    id: itemIds[5]!,
    vaultId: otherVaultId,
    userId: otherId,
    type: 'login',
    title: 'alpha',
    encryptedPayload: 'AAAA',
  });
  const expectedItems = itemTitles
    .map((title, index) => ({ title, id: itemIds[index]! }))
    .sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : a.id < b.id ? -1 : 1))
    .map((row) => row.id);
  const walkedItems: string[] = [];
  let itemCursor: string | undefined;
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await keychainRouter
      .createCaller(creatorCtx)
      .items.list({ cursor: itemCursor, limit: 2 });
    walkedItems.push(...page.items.map((row) => row.id));
    if (!page.nextCursor) break;
    itemCursor = page.nextCursor;
  }
  check(
    'keychain items keyset walk: every row once, (title,id) asc, owner-scoped, trash listed',
    JSON.stringify(walkedItems) === JSON.stringify(expectedItems),
    walkedItems.join(','),
  );
  const exactItems = await keychainRouter
    .createCaller(creatorCtx)
    .items.list({ limit: itemTitles.length });
  check(
    'keychain items exact page size closes with null nextCursor',
    exactItems.items.length === itemTitles.length && exactItems.nextCursor === null,
  );
  const shareIds = Array.from({ length: 4 }, () => crypto.randomUUID());
  const shareTimes = [
    '2026-12-30T10:00:00Z',
    '2026-12-30T12:00:00Z',
    '2026-12-30T12:00:00Z',
    '2026-12-30T09:00:00Z',
  ];
  await db.insert(keychainShares).values(
    shareTimes.map((createdAt, index) => ({
      id: shareIds[index]!,
      userId: creatorId,
      itemId: index === 2 ? itemIds[0]! : itemIds[1]!,
      tokenHash: `smoke-${suffix}-${index}`,
      title: 'alpha',
      type: 'login',
      encryptedPayload: 'AAAA',
      expiresAt: new Date('2027-01-30T00:00:00Z'),
      createdAt: new Date(createdAt),
    })),
  );
  const expectedShares = shareTimes
    .map((createdAt, index) => ({ createdAt, id: shareIds[index]! }))
    .sort((a, b) =>
      a.createdAt > b.createdAt ? -1 : a.createdAt < b.createdAt ? 1 : a.id < b.id ? 1 : -1,
    )
    .map((row) => row.id);
  const walkedShares: string[] = [];
  let shareCursor: string | undefined;
  let shareKeys: string[] = [];
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await keychainRouter
      .createCaller(creatorCtx)
      .shares.list({ cursor: shareCursor, limit: 2 });
    walkedShares.push(...page.items.map((row) => row.id));
    if (page.items[0]) shareKeys = Object.keys(page.items[0]).sort();
    if (!page.nextCursor) break;
    shareCursor = page.nextCursor;
  }
  check(
    'keychain shares keyset walk: every row once, (created_at,id) desc, owner-scoped',
    JSON.stringify(walkedShares) === JSON.stringify(expectedShares),
    walkedShares.join(','),
  );
  check(
    'keychain shares list shape keeps redaction',
    JSON.stringify(shareKeys) ===
      JSON.stringify(
        [
          'createdAt',
          'expiresAt',
          'id',
          'itemId',
          'maxViews',
          'revokedAt',
          'status',
          'title',
          'type',
          'viewCount',
        ].sort(),
      ),
    shareKeys.join(','),
  );
  const sharesForItem = await keychainRouter
    .createCaller(creatorCtx)
    .shares.list({ itemId: itemIds[1]!, limit: 2 });
  check(
    'keychain shares item filter applies before paging',
    sharesForItem.items.length === 2 && sharesForItem.nextCursor !== null,
  );
  const [annotationNode] = await db
    .insert(nodes)
    .values({
      ownerId: creatorId,
      workspaceId: workspace.id,
      kind: 'document',
      name: 'smoke.pdf',
    })
    .returning({ id: nodes.id });
  const [otherPdfNode] = await db
    .insert(nodes)
    .values({ ownerId: creatorId, workspaceId: workspace.id, kind: 'document', name: 'other.pdf' })
    .returning({ id: nodes.id });
  const [otherUserPdfNode] = await db
    .insert(nodes)
    .values({ ownerId: otherId, workspaceId: workspace.id, kind: 'document', name: 'smoke.pdf' })
    .returning({ id: nodes.id });
  if (!annotationNode || !otherPdfNode || !otherUserPdfNode)
    throw new Error('annotation node seed failed');
  const annotationRows = await db
    .insert(pdfAnnotations)
    .values([
      {
        userId: creatorId,
        workspaceId: workspace.id,
        nodeId: annotationNode.id,
        fileKey: 'smoke.pdf',
        page: 2,
        type: 'note',
        rects: [],
        createdAt: new Date('2026-12-30T10:00:00Z'),
      },
      {
        userId: creatorId,
        workspaceId: workspace.id,
        nodeId: annotationNode.id,
        fileKey: 'smoke.pdf',
        page: 1,
        type: 'note',
        rects: [],
        createdAt: new Date('2026-12-30T11:00:00Z'),
      },
      {
        userId: creatorId,
        workspaceId: workspace.id,
        nodeId: annotationNode.id,
        fileKey: 'smoke.pdf',
        page: 1,
        type: 'highlight',
        rects: [],
        createdAt: new Date('2026-12-30T11:00:00Z'),
      },
      {
        userId: creatorId,
        workspaceId: workspace.id,
        nodeId: annotationNode.id,
        fileKey: 'smoke.pdf',
        page: 1,
        type: 'note',
        rects: [],
        createdAt: new Date('2026-12-30T09:00:00Z'),
      },
      {
        userId: creatorId,
        workspaceId: workspace.id,
        nodeId: otherPdfNode.id,
        fileKey: 'other.pdf',
        page: 1,
        type: 'note',
        rects: [],
        createdAt: new Date('2026-12-30T08:00:00Z'),
      },
      {
        userId: otherId,
        workspaceId: workspace.id,
        nodeId: otherUserPdfNode.id,
        fileKey: 'smoke.pdf',
        page: 1,
        type: 'note',
        rects: [],
        createdAt: new Date('2026-12-30T07:00:00Z'),
      },
    ])
    .returning();
  const expectedAnnotations = annotationRows
    .slice(0, 4)
    .sort((a, b) => a.page - b.page || a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id)
    .map((row) => row.id);
  const walkedAnnotations: number[] = [];
  let annotationCursor: string | undefined;
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await pdfRouter
      .createCaller(creatorCtx)
      .annotations.list({ fileKey: 'smoke.pdf', cursor: annotationCursor, limit: 2 });
    walkedAnnotations.push(...page.items.map((row) => row.id));
    if (!page.nextCursor) break;
    annotationCursor = page.nextCursor;
  }
  check(
    'pdf annotations keyset walk: every row once, (page,created_at,id) asc, owner+file scoped',
    JSON.stringify(walkedAnnotations) === JSON.stringify(expectedAnnotations),
    walkedAnnotations.join(','),
  );
  const exactAnnotations = await pdfRouter
    .createCaller(creatorCtx)
    .annotations.list({ fileKey: 'smoke.pdf', limit: 4 });
  check(
    'pdf annotations exact page size closes with null nextCursor',
    exactAnnotations.items.length === 4 && exactAnnotations.nextCursor === null,
  );
  for (const [label, run] of [
    [
      'keychain items',
      () => keychainRouter.createCaller(creatorCtx).items.list({ cursor: 'not-a-cursor' }),
    ],
    [
      'keychain shares',
      () => keychainRouter.createCaller(creatorCtx).shares.list({ cursor: 'not-a-cursor' }),
    ],
    [
      'pdf annotations',
      () =>
        pdfRouter
          .createCaller(creatorCtx)
          .annotations.list({ fileKey: 'smoke.pdf', cursor: 'not-a-cursor' }),
    ],
  ] as const) {
    let malformed = '';
    try {
      await run();
    } catch (error) {
      malformed = error instanceof Error ? error.message : String(error);
    }
    check(
      `${label} malformed cursor fails closed`,
      malformed === 'Invalid pagination cursor',
      malformed,
    );
  }
  // Video bookmarks + conversations trash (§22):
  // (position_sec, id) asc and (deleted_at, id) desc
  // keysets. Equal positions/deletion times tie-break on
  // id; the other account's rows, another file's bookmark
  // and a live conversation never enter a page; the trash
  // retention purge still removes the expired row first.
  const videoBookmarkRows = await db
    .insert(videoBookmarks)
    .values([
      { userId: creatorId, path: 'smoke.mkv', positionSec: 60, name: 'mid' },
      { userId: creatorId, path: 'smoke.mkv', positionSec: 30, name: 'early-a' },
      { userId: creatorId, path: 'smoke.mkv', positionSec: 30, name: 'early-b' },
      { userId: creatorId, path: 'smoke.mkv', positionSec: 90, name: 'late' },
      { userId: creatorId, path: 'smoke.mkv', positionSec: 30, name: 'early-c' },
      { userId: otherId, path: 'smoke.mkv', positionSec: 30, name: 'other' },
      { userId: creatorId, path: 'other.mkv', positionSec: 10, name: 'other-file' },
    ])
    .returning();
  const expectedVideoBookmarks = videoBookmarkRows
    .slice(0, 5)
    .sort((a, b) => a.positionSec - b.positionSec || a.id - b.id)
    .map((row) => row.id);
  const walkedVideoBookmarks: number[] = [];
  let videoBookmarkCursor: string | undefined;
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await videoRouter
      .createCaller(creatorCtx)
      .bookmarks({ path: 'smoke.mkv', cursor: videoBookmarkCursor, limit: 2 });
    walkedVideoBookmarks.push(...page.items.map((row) => row.id));
    if (!page.nextCursor) break;
    videoBookmarkCursor = page.nextCursor;
  }
  check(
    'video bookmarks keyset walk: every row once, (position_sec,id) asc, owner+file scoped',
    JSON.stringify(walkedVideoBookmarks) === JSON.stringify(expectedVideoBookmarks),
    walkedVideoBookmarks.join(','),
  );
  const exactVideoBookmarks = await videoRouter
    .createCaller(creatorCtx)
    .bookmarks({ path: 'smoke.mkv', limit: 5 });
  check(
    'video bookmarks exact page size closes with null nextCursor',
    exactVideoBookmarks.items.length === 5 && exactVideoBookmarks.nextCursor === null,
  );
  const hour = 60 * 60 * 1000;
  const trashRows = await db
    .insert(conversations)
    .values([
      {
        userId: creatorId,
        title: 'trash-2h',
        kind: 'chat',
        deletedAt: new Date(Date.now() - 2 * hour),
      },
      {
        userId: creatorId,
        title: 'trash-1h-a',
        kind: 'chat',
        deletedAt: new Date(Date.now() - hour),
      },
      {
        userId: creatorId,
        title: 'trash-1h-b',
        kind: 'chat',
        deletedAt: new Date(Date.now() - hour),
      },
      {
        userId: creatorId,
        title: 'trash-4h',
        kind: 'chat',
        deletedAt: new Date(Date.now() - 4 * hour),
      },
      {
        userId: creatorId,
        title: 'trash-expired',
        kind: 'chat',
        deletedAt: new Date(Date.now() - 40 * 24 * hour),
      },
      { userId: otherId, title: 'trash-other', kind: 'chat', deletedAt: new Date() },
      { userId: creatorId, title: 'live', kind: 'chat' },
    ])
    .returning();
  // The two 1h rows may land a millisecond apart; expected
  // order is the (deleted_at, id) desc sort of the seeded
  // in-retention rows either way.
  const expectedTrash = trashRows
    .slice(0, 4)
    .sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0) || b.id - a.id)
    .map((row) => row.id);
  const walkedTrash: number[] = [];
  let trashCursor: string | undefined;
  for (let guard = 0; guard < 10; guard += 1) {
    const page = await agentRouter
      .createCaller(creatorCtx)
      .conversations.trash({ cursor: trashCursor, limit: 2 });
    walkedTrash.push(...page.items.map((row) => row.id));
    if (!page.nextCursor) break;
    trashCursor = page.nextCursor;
  }
  check(
    'conversations trash keyset walk: every row once, (deleted_at,id) desc, owner+trashed scoped',
    JSON.stringify(walkedTrash) === JSON.stringify(expectedTrash),
    walkedTrash.join(','),
  );
  const expiredLeft = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, trashRows[4]?.id ?? -1));
  check('conversations trash retention purge removed the expired row', expiredLeft.length === 0);
  const exactTrash = await agentRouter.createCaller(creatorCtx).conversations.trash({ limit: 4 });
  check(
    'conversations trash exact page size closes with null nextCursor',
    exactTrash.items.length === 4 && exactTrash.nextCursor === null,
  );
  for (const [label, run] of [
    [
      'video bookmarks',
      () =>
        videoRouter
          .createCaller(creatorCtx)
          .bookmarks({ path: 'smoke.mkv', cursor: 'not-a-cursor' }),
    ],
    [
      'conversations trash',
      () => agentRouter.createCaller(creatorCtx).conversations.trash({ cursor: 'not-a-cursor' }),
    ],
  ] as const) {
    let malformed = '';
    try {
      await run();
    } catch (error) {
      malformed = error instanceof Error ? error.message : String(error);
    }
    check(
      `${label} malformed cursor fails closed`,
      malformed === 'Invalid pagination cursor',
      malformed,
    );
  }
} finally {
  await db
    .delete(idempotencyKeys)
    .where(eq(idempotencyKeys.actorId, userId))
    .catch(() => undefined);
  // audit_events is append-only (trigger): cleanup is an audited
  // purge, so it sets the purge GUC transaction-locally.
  await db
    .transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.append_only_purge', 'on', true)`);
      await tx.delete(auditEvents).where(eq(auditEvents.userId, userId));
    })
    .catch(() => undefined);
  if (smokeWorkspaceId) {
    await db
      .delete(mediaDerivatives)
      .where(eq(mediaDerivatives.workspaceId, smokeWorkspaceId))
      .catch(() => undefined);
  }
  await db
    .delete(jobs)
    .where(eq(jobs.userId, userId))
    .catch(() => undefined);
  await db
    .delete(outboxEvents)
    .where(eq(outboxEvents.userId, userId))
    .catch(() => undefined);
  await db
    .delete(user)
    .where(eq(user.id, userId))
    .catch(() => undefined);
  await db
    .delete(user)
    .where(eq(user.id, otherId))
    .catch(() => undefined);
  for (const sha of createdShas) {
    await db
      .delete(blobs)
      .where(eq(blobs.sha256, sha))
      .catch(() => undefined);
  }
  await rm(blobRoot, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`db-wiring-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('db-wiring-smoke: all checks passed');
process.exit(0);
