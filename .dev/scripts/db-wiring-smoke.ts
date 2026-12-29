/**
 * DB wiring integration suite (issues #296/#297/#298/#323): nodes
 * backfill, blob upload + GC, idempotency expiry sweep, chat seq
 * legacy backfill and same-transaction audit — against real Postgres
 * (DATABASE_URL; CI build shard provides it and `db:push` creates the
 * schema). Every job runs twice where idempotence is the contract.
 *
 * Run: DATABASE_URL=postgres://… bun run .dev/scripts/db-wiring-smoke.ts
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import { user } from '../../packages/client/src/db/auth-schema';
import { getDb } from '../../packages/client/src/db/index';
import {
  agentMessages,
  auditEvents,
  blobs,
  conversations,
  diagrams,
  documentStates,
  fileVersions,
  idempotencyKeys,
  nodes,
  outboxEvents,
  sheetWorkbooks,
  workspaceMembers,
  workspaces,
} from '../../packages/client/src/db/schema';
import { allocateAgentSeqs, ensureAgentSeq } from '../../packages/server/src/agent/agent-seq';
import { LocalBlobStore, sha256Hex } from '../../packages/server/src/blob-store';
import { runBlobGc, uploadBlob } from '../../packages/server/src/blob-upload';
import { sweepExpiredIdempotencyKeys } from '../../packages/server/src/idempotency';
import { backfillNodes, legacyNodeId } from '../../packages/server/src/nodes-backfill';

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
  await db.insert(workspaceMembers).values({
    workspaceId: workspace.id,
    userId,
    role: 'owner',
  });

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
    'upload creates file node at version 1',
    upload1.versionNo === 1 && upload1.sizeBytes === bytes.byteLength,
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
      actorId: userId,
      key: `expired-${suffix}`,
      requestHash: 'a'.repeat(64),
      status: 'completed',
      response: { ok: true },
      createdAt: new Date(now.getTime() - 48 * 60 * 60 * 1000),
      expiresAt: new Date(now.getTime() - 60_000),
    },
    {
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

  // --- Chat seq (31): legacy NULL seq backfill + allocation -----------
  const [conversation] = await db
    .insert(conversations)
    .values({ userId, title: 'Legacy', kind: 'chat' })
    .returning();
  if (!conversation) throw new Error('conversation seed failed');
  await db.insert(agentMessages).values([
    {
      conversationId: conversation.id,
      seq: null,
      role: 'user',
      parts: [{ type: 'text', text: 'one' }],
    },
    {
      conversationId: conversation.id,
      seq: null,
      role: 'assistant',
      parts: [{ type: 'text', text: 'two' }],
    },
  ]);
  const cursors = await db.transaction(async (tx) => {
    const ensured = await ensureAgentSeq(tx, conversation.id);
    const [next] = await allocateAgentSeqs(tx, conversation.id, 1);
    await tx.insert(agentMessages).values({
      conversationId: conversation.id,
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
    'legacy messages backfill gapless seqs in id order',
    JSON.stringify(seqs) === '[1,2,3]',
    JSON.stringify(seqs),
  );
  check(
    'legacy history counts as read, new seq continues the counter',
    cursors.ensured.lastSeq === 2 && cursors.ensured.lastReadSeq === 2 && cursors.next === 3,
  );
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
