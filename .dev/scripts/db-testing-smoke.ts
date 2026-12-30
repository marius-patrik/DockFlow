/**
 * DB testing suite (database.md §20, PLAN row 15) against real
 * PostgreSQL (DATABASE_URL; CI build shard provides PG17 + db:push):
 * constraint suite (partial-unique restore conflict, FK cascades,
 * status/source CHECK), search permission filtering, soft-delete
 * purge, query-plan assertions on hot paths, and factory +
 * transaction-rollback isolation. RLS cross-tenant is
 * workspace-rls-smoke.ts; JSONB/outbox/concurrent-edit is
 * db-wiring-smoke.ts; migration replay is
 * db-migration-replay-smoke.ts; backup restore is backup-drill.ts.
 */
import { and, eq, sql } from 'drizzle-orm';
import { user } from '../../packages/server/src/db/auth-schema';
import { getDb } from '../../packages/server/src/db/index';
import { nodes } from '../../packages/server/src/db/nodes-schema';
import {
  agentMessages,
  conversations,
  musicTracks,
  workspaces,
} from '../../packages/server/src/db/schema';
import { searchChunks } from '../../packages/server/src/db/search-schema';
import { purgeTrashedNode } from '../../packages/server/src/purge-trashed-node';
import { searchProjection } from '../../packages/server/src/search-projection';
import { trashNode } from '../../packages/server/src/trash-node';
import { factorySuffix } from './factory-suffix';
import { makeNode } from './make-node';
import { makeSearchChunk } from './make-search-chunk';
import { makeTrack } from './make-track';
import { makeUser } from './make-user';
import { makeWorkspace } from './make-workspace';
import { withRollback } from './with-rollback';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

function sqlState(error: unknown): string {
  let current: unknown = error;
  while (current && typeof current === 'object') {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string') return code;
    current = (current as { cause?: unknown }).cause;
  }
  return '';
}

if (!process.env.DATABASE_URL) {
  console.error('FAIL  DATABASE_URL is required for the DB testing suite');
  process.exit(1);
}
const db = getDb();
if (!db) {
  console.error('FAIL  getDb() returned null with DATABASE_URL set');
  process.exit(1);
}

const owner = makeUser('dbtesting-owner');
const other = makeUser('dbtesting-other');
const term = factorySuffix('zqxterm').replaceAll('-', '');

try {
  await db.insert(user).values([owner, other]);
  const [ownerWs] = await db.insert(workspaces).values(makeWorkspace(owner.id)).returning();
  const [otherWs] = await db.insert(workspaces).values(makeWorkspace(other.id)).returning();
  if (!ownerWs || !otherWs) throw new Error('workspace factory seed failed');

  // --- Constraint suite: partial-unique restore conflict (§20/§11) ---
  const [personal] = await db
    .insert(workspaces)
    .values(makeWorkspace(owner.id, 'personal'))
    .returning();
  if (!personal) throw new Error('personal workspace seed failed');
  const secondPersonal = await db
    .insert(workspaces)
    .values(makeWorkspace(owner.id, 'personal'))
    .then(
      () => '',
      (error: unknown) => sqlState(error),
    );
  check('second live personal workspace refused 23505', secondPersonal === '23505', secondPersonal);
  await db.update(workspaces).set({ deletedAt: new Date() }).where(eq(workspaces.id, personal.id));
  const [replacement] = await db
    .insert(workspaces)
    .values(makeWorkspace(owner.id, 'personal'))
    .returning();
  check('personal workspace insertable after soft delete', Boolean(replacement));
  const restoreConflict = await db
    .update(workspaces)
    .set({ deletedAt: null })
    .where(eq(workspaces.id, personal.id))
    .then(
      () => '',
      (error: unknown) => sqlState(error),
    );
  check(
    'restoring over a live personal workspace refused 23505',
    restoreConflict === '23505',
    restoreConflict,
  );
  await db.delete(workspaces).where(eq(workspaces.id, personal.id));
  if (replacement) await db.delete(workspaces).where(eq(workspaces.id, replacement.id));

  // --- Constraint suite: CHECK + FK cascades (§20/§14) ---
  const badSource = await db
    .insert(musicTracks)
    .values({ ...makeTrack(owner.id, ownerWs.id), source: 'not-a-source' as never })
    .then(
      () => '',
      (error: unknown) => sqlState(error),
    );
  check(
    'music_tracks.source outside the closed set refused 23514',
    badSource === '23514',
    badSource,
  );

  const cascadeUser = makeUser('dbtesting-cascade');
  await db.insert(user).values(cascadeUser);
  const [cascadeWs] = await db.insert(workspaces).values(makeWorkspace(cascadeUser.id)).returning();
  if (!cascadeWs) throw new Error('cascade workspace seed failed');
  const [cascadeTrack] = await db
    .insert(musicTracks)
    .values(makeTrack(cascadeUser.id, cascadeWs.id))
    .returning();
  const [parent] = await db
    .insert(nodes)
    .values(makeNode(cascadeUser.id, cascadeWs.id))
    .returning();
  if (!cascadeTrack || !parent) throw new Error('cascade seed failed');
  const [child] = await db
    .insert(nodes)
    .values({ ...makeNode(cascadeUser.id, cascadeWs.id, 'document'), parentId: parent.id })
    .returning();
  if (!child) throw new Error('child node seed failed');
  await db.delete(nodes).where(eq(nodes.id, parent.id));
  const childLeft = await db.select({ id: nodes.id }).from(nodes).where(eq(nodes.id, child.id));
  check('deleting a parent node cascades to children', childLeft.length === 0);
  await db.delete(user).where(eq(user.id, cascadeUser.id));
  const trackLeft = await db
    .select({ id: musicTracks.id })
    .from(musicTracks)
    .where(eq(musicTracks.id, cascadeTrack.id));
  check('deleting a user cascades to owned tracks', trackLeft.length === 0);

  // --- Search permission filtering (§20) ---
  const [ownerSearchNode] = await db
    .insert(nodes)
    .values(makeNode(owner.id, ownerWs.id, 'document'))
    .returning();
  const [otherSearchNode] = await db
    .insert(nodes)
    .values(makeNode(other.id, otherWs.id, 'document'))
    .returning();
  if (!ownerSearchNode || !otherSearchNode) throw new Error('search node seed failed');
  await db
    .insert(searchChunks)
    .values([
      makeSearchChunk(owner.id, ownerWs.id, term, ownerSearchNode.id),
      makeSearchChunk(other.id, otherWs.id, term, otherSearchNode.id),
    ]);
  const ownHits = await searchProjection(db, owner.id, term);
  check(
    'search returns only the caller\u2019s chunks',
    ownHits.length === 1 && ownHits[0]?.title.includes(term) === true,
    `${ownHits.length} hits`,
  );
  const wrongWorkspace = await searchProjection(db, owner.id, term, {
    workspaceId: otherWs.id,
  });
  check('search workspace filter excludes other workspaces', wrongWorkspace.length === 0);

  // --- Soft-delete purge (§20/§11) ---
  const [purgeParent] = await db.insert(nodes).values(makeNode(owner.id, ownerWs.id)).returning();
  if (!purgeParent) throw new Error('purge seed failed');
  const [purgeChild] = await db
    .insert(nodes)
    .values({ ...makeNode(owner.id, ownerWs.id, 'document'), parentId: purgeParent.id })
    .returning();
  if (!purgeChild) throw new Error('purge child seed failed');
  check(
    'trash moves the node to trash',
    await trashNode(db, { ownerId: owner.id, nodeId: purgeParent.id }),
  );
  const cascade = await purgeTrashedNode(db, { ownerId: owner.id, nodeId: purgeParent.id });
  const purgedLeft = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(and(eq(nodes.ownerId, owner.id), eq(nodes.id, purgeChild.id)));
  check(
    'purge hard-deletes the trashed subtree',
    cascade.nodes >= 1 && purgedLeft.length === 0,
    `${cascade.nodes} nodes`,
  );

  // --- Query-plan assertions on hot paths (§20/§6) ---
  const [conversation] = await db
    .insert(conversations)
    .values({ userId: owner.id, workspaceId: ownerWs.id, title: 'Plan probe' })
    .returning();
  if (!conversation) throw new Error('conversation seed failed');
  await db.insert(agentMessages).values({
    conversationId: conversation.id,
    senderId: owner.id,
    seq: 1,
    role: 'user',
    parts: [{ type: 'text', text: 'plan probe' }],
  });
  const plans: Array<[string, string]> = [
    [
      'chat history pages by (conversation_id, seq) index',
      `select id from chat_messages where conversation_id = ${conversation.id} order by seq desc limit 50`,
    ],
    [
      'folder list uses the live parent index',
      `select id from nodes where owner_id = '${owner.id}' and parent_id is null and deleted_at is null order by updated_at desc limit 50`,
    ],
    [
      'desktop load lists conversations by (user_id, updated_at) index',
      `select id from conversations where user_id = '${owner.id}' and deleted_at is null order by updated_at desc, id desc limit 50`,
    ],
    [
      'search uses the tsvector GIN index',
      `select id from search_chunks where user_id = '${owner.id}' and search_vector @@ websearch_to_tsquery('simple', '${term}') limit 20`,
    ],
  ];
  for (const [name, query] of plans) {
    const planText = await db.transaction(async (tx) => {
      await tx.execute(sql`set local enable_seqscan = off`);
      const result = await tx.execute(sql.raw(`explain (format json) ${query}`));
      return JSON.stringify(result.rows);
    });
    check(
      name,
      /Index (Only )?Scan|Bitmap Index Scan/.test(planText) &&
        !/"Node Type": ?"Seq Scan"/.test(planText),
    );
  }

  // --- Factory + rollback isolation (§20) ---
  const rolledBack = makeUser('dbtesting-rollback');
  await withRollback(db, async (tx) => {
    await tx.insert(user).values(rolledBack);
    const inside = await tx.select({ id: user.id }).from(user).where(eq(user.id, rolledBack.id));
    check('rollback fixture visible inside its transaction', inside.length === 1);
  });
  const afterRollback = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, rolledBack.id));
  check('rollback fixture leaves no rows behind', afterRollback.length === 0);
} finally {
  await db
    .delete(user)
    .where(eq(user.id, owner.id))
    .catch(() => undefined);
  await db
    .delete(user)
    .where(eq(user.id, other.id))
    .catch(() => undefined);
}

if (failures > 0) {
  console.error(`db-testing-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('db-testing-smoke: all checks passed');
