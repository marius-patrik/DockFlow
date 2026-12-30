/**
 * Cross-tenant RLS isolation suite (DB slice 5, issue #322).
 *
 * Runs against real Postgres (DATABASE_URL; CI build shard provides
 * the service and `db:push` creates the schema + RLS helper). Two
 * tenants are seeded as the table owner, then every attempt runs as a
 * fresh non-owner, NOBYPASSRLS role — the shape the app role must
 * have in production — with the transaction-local `app.user_id`
 * principal the server sets. Cross-tenant read/write/join/update/
 * delete, unset-context, self-join and invite-claim cases must all
 * fail closed; the owner's own rows and a shared membership must work.
 *
 * Run: DATABASE_URL=postgres://… bun run .dev/scripts/workspace-rls-smoke.ts
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';
import { LocalBlobStore } from '../../packages/server/src/blob-store';
import { configuredRoleNames } from '../../packages/server/src/database/configured-role-names';
import * as authSchema from '../../packages/server/src/db/auth-schema';
import { rlsEnforcementSql } from '../../packages/server/src/db/rls-enforcement-sql';
import * as appSchema from '../../packages/server/src/db/schema';
import { eraseAccountData } from '../../packages/server/src/erase-account-data';
import { eraseWorkspaceData } from '../../packages/server/src/erase-workspace-data';
import { exportWorkspaceData } from '../../packages/server/src/export-workspace-data';
import { planAccountErasure } from '../../packages/server/src/plan-account-erasure';
import { resolveNodeAccess } from '../../packages/server/src/resolve-node-access';
import { runBlobGc } from '../../packages/server/src/run-blob-gc';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('FAIL  DATABASE_URL is required for the cross-tenant RLS suite');
  process.exit(1);
}

const suffix = `${process.pid}-${Date.now().toString(36)}`;
const userA = `rls-a-${suffix}`;
const userB = `rls-b-${suffix}`;
const userC = `rls-c-${suffix}`;
const userD = `rls-d-${suffix}`;
const userE = `rls-e-${suffix}`;
const wsA = randomUUID();
const wsB = randomUUID();
const role = `dockflow_rls_test_${process.pid}`;
const inviteToken = `invite-${randomUUID()}`;
const inviteHash = createHash('sha256').update(inviteToken).digest('hex');

const pool = new Pool({
  connectionString: databaseUrl,
  options: '-c search_path=app,auth,system,public,pg_temp',
});

async function asPrincipal<T>(
  principal: string | null,
  run: (client: PoolClient) => Promise<T>,
  inviteTokenHash?: string,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(`set local role ${role}`);
    if (principal) {
      await client.query("select set_config('app.user_id', $1, true)", [principal]);
    }
    if (inviteTokenHash) {
      await client.query("select set_config('app.invite_token_hash', $1, true)", [inviteTokenHash]);
    }
    const result = await run(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function expectRlsRejection(name: string, run: () => Promise<unknown>) {
  try {
    await run();
    check(name, false, 'statement succeeded');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    check(name, message.includes('row-level security'), message);
  }
}

try {
  // Enforcement switch DDL (migration 0013 / db:push post-step): roles,
  // grants, panel membership, FORCE. Idempotent; this suite connects
  // as the owner/admin, the shape db:push and db:roles run as.
  const roleNames = configuredRoleNames(process.env);
  await pool.query(rlsEnforcementSql(roleNames));
  const forced = await pool.query<{ relname: string; relforcerowsecurity: boolean }>(
    `select relname, relforcerowsecurity from pg_class
      where relnamespace in (select oid from pg_namespace where nspname in ('app','auth','system'))
        and relname in ('workspaces', 'workspace_members', 'workspace_invites')`,
  );
  check(
    'workspace tables FORCE row security',
    forced.rows.length === 3 && forced.rows.every((r) => r.relforcerowsecurity),
    forced.rows.map((r) => `${r.relname}=${r.relforcerowsecurity}`).join('/'),
  );
  const appRole = await pool.query<{ rolbypassrls: boolean; rolsuper: boolean; member: boolean }>(
    `select rolbypassrls, rolsuper,
            pg_has_role($1, $2, 'member') as member
       from pg_roles where rolname = $1`,
    [roleNames.app, roleNames.panel],
  );
  check(
    'app role is NOBYPASSRLS non-superuser and panel member',
    appRole.rows[0]?.rolbypassrls === false &&
      appRole.rows[0]?.rolsuper === false &&
      appRole.rows[0]?.member === true,
  );

  // Seed as owner (migrator shape): two tenants, B invites C into wsB,
  // A is a plain member of wsB (shared workspace visibility).
  await pool.query(
    `insert into "user" (id, name, email, email_verified, created_at, updated_at)
     values ($1, 'RLS A', $2, true, now(), now()),
            ($3, 'RLS B', $4, true, now(), now()),
            ($5, 'RLS C', $6, true, now(), now())`,
    [
      userA,
      `${userA}@test.invalid`,
      userB,
      `${userB}@test.invalid`,
      userC,
      `${userC}@test.invalid`,
    ],
  );
  await pool.query(
    `insert into workspaces (id, owner_id, name, slug)
     values ($1, $2, 'A workspace', $3), ($4, $5, 'B workspace', $6)`,
    [wsA, userA, `a-${suffix}`, wsB, userB, `b-${suffix}`],
  );
  await pool.query(
    `insert into workspace_members (workspace_id, user_id, role)
     values ($1, $2, 'owner'), ($3, $4, 'owner'), ($3, $2, 'member')`,
    [wsA, userA, wsB, userB],
  );
  await pool.query(
    `insert into workspace_invites (id, workspace_id, role, token_hash, created_by, expires_at)
     values ($1, $2, 'member', $3, $4, now() + interval '1 day')`,
    [randomUUID(), wsB, inviteHash, userB],
  );
  await pool.query(`create role ${role} nologin nosuperuser nobypassrls`);
  await pool.query(
    `grant select, insert, update, delete on workspaces, workspace_members, workspace_invites to ${role}`,
  );

  // Owner/admin connection bypasses RLS (superuser/BYPASSRLS): this is
  // why the app must connect as the non-owner role; the suite proves
  // isolation for that role shape.
  const ownerRows = await pool.query('select id from workspaces where id in ($1, $2)', [wsA, wsB]);
  check('table owner sees both tenants (app role must be non-owner)', ownerRows.rowCount === 2);

  // Unset principal: zero rows everywhere, fail closed.
  const unset = await asPrincipal(null, async (client) => {
    const ws = await client.query('select id from workspaces where id in ($1, $2)', [wsA, wsB]);
    const members = await client.query(
      'select user_id from workspace_members where workspace_id in ($1, $2)',
      [wsA, wsB],
    );
    const invites = await client.query('select id from workspace_invites where workspace_id = $1', [
      wsB,
    ]);
    return [ws.rowCount, members.rowCount, invites.rowCount];
  });
  check(
    'unset principal sees zero rows',
    unset.every((n) => n === 0),
    unset.join('/'),
  );

  // A reads own workspace + shared wsB (member), only own membership rows.
  const aView = await asPrincipal(userA, async (client) => {
    const ws = await client.query('select id from workspaces where id in ($1, $2) order by id', [
      wsA,
      wsB,
    ]);
    const members = await client.query(
      'select workspace_id, role from workspace_members where workspace_id in ($1, $2)',
      [wsA, wsB],
    );
    const joined = await client.query(
      `select w.id from workspaces w
       join workspace_members m on m.workspace_id = w.id
       where w.id in ($1, $2)`,
      [wsA, wsB],
    );
    const invites = await client.query('select id from workspace_invites where workspace_id = $1', [
      wsB,
    ]);
    return {
      ws: ws.rows.map((r) => r.id),
      members: members.rows,
      joined: joined.rowCount,
      invites: invites.rowCount,
    };
  });
  check('member reads own + shared workspace', aView.ws.length === 2);
  check(
    'member reads only own membership rows',
    aView.members.length === 2 &&
      aView.members.every((m) => m.role === 'owner' || m.role === 'member'),
  );
  check('join stays inside the tenant boundary', aView.joined === 2);
  check('plain member cannot read workspace invites', aView.invites === 0);

  // C (no memberships) sees nothing of either tenant.
  const cView = await asPrincipal(userC, async (client) => {
    const ws = await client.query('select id from workspaces where id in ($1, $2)', [wsA, wsB]);
    const members = await client.query(
      'select user_id from workspace_members where workspace_id in ($1, $2)',
      [wsA, wsB],
    );
    return [ws.rowCount, members.rowCount];
  });
  check(
    'non-member sees zero tenant rows',
    cView.every((n) => n === 0),
    cView.join('/'),
  );

  // Cross-tenant writes: update/delete affect zero rows, inserts reject.
  const crossWrite = await asPrincipal(userC, async (client) => {
    const updated = await client.query("update workspaces set name = 'hacked' where id = $1", [
      wsA,
    ]);
    const deleted = await client.query('delete from workspaces where id = $1', [wsA]);
    const memberDeleted = await client.query(
      'delete from workspace_members where workspace_id = $1 and user_id = $2',
      [wsA, userA],
    );
    return [updated.rowCount, deleted.rowCount, memberDeleted.rowCount];
  });
  check(
    'cross-tenant update/delete affect zero rows',
    crossWrite.every((n) => n === 0),
    crossWrite.join('/'),
  );

  await expectRlsRejection('insert workspace owned by another user rejects', () =>
    asPrincipal(userC, (client) =>
      client.query('insert into workspaces (id, owner_id, name, slug) values ($1, $2, $3, $4)', [
        randomUUID(),
        userA,
        'Forged',
        `forged-${suffix}`,
      ]),
    ),
  );
  await expectRlsRejection('self-join by workspace UUID rejects', () =>
    asPrincipal(userC, (client) =>
      client.query(
        "insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'admin')",
        [wsA, userC],
      ),
    ),
  );
  await expectRlsRejection('plain member cannot grant membership', () =>
    asPrincipal(userA, (client) =>
      client.query(
        "insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'member')",
        [wsB, userC],
      ),
    ),
  );
  await expectRlsRejection('plain member cannot create invites', () =>
    asPrincipal(userA, (client) =>
      client.query(
        `insert into workspace_invites (id, workspace_id, role, token_hash, created_by, expires_at)
         values ($1, $2, 'member', $3, $4, now() + interval '1 day')`,
        [randomUUID(), wsB, createHash('sha256').update(randomUUID()).digest('hex'), userA],
      ),
    ),
  );

  // Invite claim: C presents the token hash, sees exactly that invite,
  // claims it and enrols; afterwards C is a member of wsB only.
  const claimed = await asPrincipal(
    userC,
    async (client) => {
      const visible = await client.query(
        'select workspace_id from workspace_invites where token_hash = $1',
        [inviteHash],
      );
      const updated = await client.query(
        'update workspace_invites set accepted_at = now(), accepted_by = $1 where token_hash = $2 returning id',
        [userC, inviteHash],
      );
      const enrolled = await client.query(
        "insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'member') returning role",
        [wsB, userC],
      );
      return { visible: visible.rowCount, updated: updated.rowCount, role: enrolled.rows[0]?.role };
    },
    inviteHash,
  );
  check(
    'invitee sees and claims exactly the presented invite',
    claimed.visible === 1 && claimed.updated === 1,
  );
  check('invitee enrols as member after claim', claimed.role === 'member');

  const cAfter = await asPrincipal(userC, async (client) => {
    const ws = await client.query('select id from workspaces where id in ($1, $2)', [wsA, wsB]);
    return ws.rows.map((r) => r.id);
  });
  check('claimed member reads the joined workspace only', cAfter.length === 1 && cAfter[0] === wsB);

  // Workspace creation shape: owner inserts workspace + own membership.
  const created = await asPrincipal(userC, async (client) => {
    const id = randomUUID();
    await client.query(
      'insert into workspaces (id, owner_id, name, slug) values ($1, $2, $3, $4)',
      [id, userC, 'C workspace', `c-${suffix}`],
    );
    const member = await client.query(
      "insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'owner') returning role",
      [id, userC],
    );
    return member.rows[0]?.role;
  });
  check('owner creates workspace and enrols as owner', created === 'owner');

  // Ownership transfer shape (workspaces_owner_transfer policy): C
  // enrols B as member, promotes B to owner, demotes self to admin,
  // then hands owner_id to B — all as principal C under RLS.
  const wsC = await pool.query<{ id: string }>(
    'select id from workspaces where owner_id = $1 and slug = $2',
    [userC, `c-${suffix}`],
  );
  const transferred = await asPrincipal(userC, async (client) => {
    const id = wsC.rows[0]?.id;
    await client.query(
      "insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'member')",
      [id, userB],
    );
    await client.query(
      "update workspace_members set role = 'owner' where workspace_id = $1 and user_id = $2",
      [id, userB],
    );
    await client.query(
      "update workspace_members set role = 'admin' where workspace_id = $1 and user_id = $2",
      [id, userC],
    );
    const updated = await client.query(
      'update workspaces set owner_id = $1 where id = $2 returning owner_id',
      [userB, id],
    );
    return updated.rows[0]?.owner_id;
  });
  check('owner transfers workspace to promoted member under RLS', transferred === userB);

  // Multi-tenancy remainder (database.md §2): inherited node
  // permissions, per-workspace export and erasure against real rows.
  const db = drizzle(pool, { schema: { ...appSchema, ...authSchema } });
  const folderA = randomUUID();
  const docA = randomUUID();
  const folderB = randomUUID();
  const crossedDoc = randomUUID();
  await pool.query(
    `insert into nodes (id, owner_id, workspace_id, parent_id, kind, name) values
       ($1, $2, $3, null, 'folder', 'A folder'),
       ($4, $2, $3, $1, 'document', 'A doc'),
       ($5, $6, $7, null, 'folder', 'B folder'),
       ($8, $2, $3, $5, 'document', 'crossed doc')`,
    [folderA, userA, wsA, docA, folderB, userB, wsB, crossedDoc],
  );
  const ownerAccess = await db.transaction((tx) =>
    resolveNodeAccess(tx, { workspaceId: wsA, nodeId: docA, userId: userA }),
  );
  check('node owner inherits owner role through ancestors', ownerAccess.role === 'owner');
  const outsiderAccess = await db.transaction((tx) =>
    resolveNodeAccess(tx, { workspaceId: wsA, nodeId: docA, userId: userC }),
  );
  check('non-member node access fails closed', outsiderAccess.role === null);
  const crossedAccess = await db.transaction((tx) =>
    resolveNodeAccess(tx, { workspaceId: wsA, nodeId: crossedDoc, userId: userA }),
  );
  check(
    'cross-workspace ancestor fails closed',
    crossedAccess.role === null && crossedAccess.reason === 'cross-workspace-ancestor',
  );
  const exported = await db.transaction((tx) => exportWorkspaceData(tx, wsA, 1));
  check(
    'workspace export carries tenant rows with truncation flags',
    (exported.tables.nodes?.rows.length ?? 0) === 1 &&
      exported.tables.nodes?.truncated === true &&
      exported.tables.search_chunks !== undefined,
  );
  check(
    'workspace export contains no other tenant rows',
    Object.values(exported.tables).every((table) =>
      table.rows.every((row) => row.workspace_id === wsA),
    ),
  );

  // Erasure: a throwaway workspace with node + search chunk + audit
  // row hard-deletes; the audit trail survives set-null and the
  // other tenants' rows are untouched.
  const wsErase = randomUUID();
  const nodeErase = randomUUID();
  await pool.query(
    `insert into workspaces (id, owner_id, name, slug, kind)
     values ($1, $2, 'Erase me', $3, 'shared')`,
    [wsErase, userA, `erase-${suffix}`],
  );
  await pool.query(
    'insert into workspace_members (workspace_id, user_id, role) values ($1, $2, $3)',
    [wsErase, userA, 'owner'],
  );
  await pool.query(
    `insert into nodes (id, owner_id, workspace_id, kind, name)
     values ($1, $2, $3, 'document', 'erase doc')`,
    [nodeErase, userA, wsErase],
  );
  await pool.query(
    `insert into search_chunks (user_id, workspace_id, node_id, chunk_index, title, body)
     values ($1, $2, $3, 0, 'erase', 'erase body')`,
    [userA, wsErase, nodeErase],
  );
  await pool.query(
    `insert into audit_events (workspace_id, user_id, actor_type, actor_id, action, entity_type, entity_id)
     values ($1::uuid, $2, 'user', $2, 'workspace.erased', 'workspace', $1)`,
    [wsErase, userA],
  );
  const erased = await db.transaction((tx) => eraseWorkspaceData(tx, wsErase));
  const afterErase = await pool.query(
    `select
       (select count(*)::int from workspaces where id = $1) as workspace_rows,
       (select count(*)::int from nodes where workspace_id = $1) as node_rows,
       (select count(*)::int from search_chunks where workspace_id = $1) as chunk_rows,
       (select count(*)::int from workspace_members where workspace_id = $1) as member_rows,
       (select count(*)::int from audit_events where entity_id = $1::text and workspace_id is null) as audit_rows,
       (select count(*)::int from nodes where workspace_id = $2) as other_tenant_nodes`,
    [wsErase, wsA],
  );
  const counts = afterErase.rows[0] as Record<string, number>;
  check(
    'workspace erasure hard-deletes tenant rows, audit survives, neighbours intact',
    erased.rowCounts.nodes === 1 &&
      counts.workspace_rows === 0 &&
      counts.node_rows === 0 &&
      counts.chunk_rows === 0 &&
      counts.member_rows === 0 &&
      counts.audit_rows === 1 &&
      (counts.other_tenant_nodes ?? 0) >= 2,
    JSON.stringify(counts),
  );
  // Account erasure (database.md §2 remainder): D erases itself with
  // a transfer of the shared team workspace to E; neighbours, the
  // audit trail and a shared blob survive, everything D-owned goes,
  // and blob GC then collects only the sole-owned blob past grace.
  const wsPersonalD = randomUUID();
  const wsPersonalE = randomUUID();
  const wsTeam = randomUUID();
  const wsNeighbours = randomUUID();
  const folderD = randomUUID();
  const childE = randomUUID();
  const emailD = `${userD}@test.invalid`;
  await pool.query(
    `insert into "user" (id, name, email, email_verified, created_at, updated_at)
     values ($1, 'Erase D', $2, true, now(), now()), ($3, 'Neighbour E', $4, true, now(), now())`,
    [userD, emailD, userE, `${userE}@test.invalid`],
  );
  await pool.query(
    `insert into workspaces (id, owner_id, name, slug, kind) values
       ($1, $2, 'Personal', $3, 'personal'),
       ($4, $5, 'Personal', $6, 'personal'),
       ($7, $2, 'Team', $8, 'shared'),
       ($9, $5, 'Neighbours', $10, 'shared')`,
    [
      wsPersonalD,
      userD,
      `personal-d-${suffix}`,
      wsPersonalE,
      userE,
      `personal-e-${suffix}`,
      wsTeam,
      `team-${suffix}`,
      wsNeighbours,
      `neighbours-${suffix}`,
    ],
  );
  await pool.query(
    `insert into workspace_members (workspace_id, user_id, role) values
       ($1, $2, 'owner'), ($3, $4, 'owner'),
       ($5, $2, 'owner'), ($5, $4, 'member'),
       ($6, $4, 'owner'), ($6, $2, 'member')`,
    [wsPersonalD, userD, wsPersonalE, userE, wsTeam, wsNeighbours],
  );
  await pool.query(
    `insert into session (id, expires_at, token, created_at, updated_at, user_id)
     values ($1, now() + interval '1 day', $2, now(), now(), $3)`,
    [randomUUID(), `session-${suffix}`, userD],
  );
  await pool.query(
    `insert into mcp_tokens (id, user_id, name, token_hash, prefix)
     values ($1, $2, 'erase me', $3, 'dfmcp_erase')`,
    [randomUUID(), userD, createHash('sha256').update(`mcp-${suffix}`).digest('hex')],
  );
  const vaultD = randomUUID();
  const itemD = randomUUID();
  await pool.query(
    `insert into keychain_vaults (id, user_id, kdf_salt, kdf_params, wrapped_key, recovery_salt, recovery_wrapped_key)
     values ($1, $2, 'salt', '{}'::jsonb, 'wrapped', 'rsalt', 'rwrapped')`,
    [vaultD, userD],
  );
  await pool.query(
    `insert into keychain_items (id, vault_id, user_id, type, encrypted_payload)
     values ($1, $2, $3, 'login', 'ciphertext')`,
    [itemD, vaultD, userD],
  );
  await pool.query(
    `insert into keychain_shares (id, user_id, item_id, token_hash, encrypted_payload, expires_at)
     values ($1, $2, $3, $4, 'ciphertext', now() + interval '1 day')`,
    [randomUUID(), userD, itemD, createHash('sha256').update(`share-${suffix}`).digest('hex')],
  );
  await pool.query(
    `insert into verification (id, identifier, value, expires_at, created_at, updated_at)
     values ($1, $2, 'code', now() + interval '1 hour', now(), now())`,
    [randomUUID(), emailD],
  );
  await pool.query(
    `insert into idempotency_keys (workspace_id, actor_id, key, request_hash, status, response, expires_at)
     values ($1, $2, $3, $4, 'completed', '{}'::jsonb, now() + interval '1 day')`,
    [wsPersonalD, userD, `erase-${suffix}`, 'a'.repeat(64)],
  );
  await pool.query(
    `insert into audit_events (workspace_id, user_id, actor_type, actor_id, action, entity_type, entity_id)
     values ($1::uuid, $2, 'user', $2, 'workspace.created', 'workspace', $1)`,
    [wsTeam, userD],
  );
  await pool.query(
    `insert into outbox_events (workspace_id, user_id, topic, payload)
     values ($1, $2, 'workspace.member.changed', '{}'::jsonb)`,
    [wsPersonalD, userD],
  );
  await pool.query(
    `insert into nodes (id, owner_id, workspace_id, parent_id, kind, name) values
       ($1, $2, $3, null, 'folder', 'D folder'),
       ($4, $5, $3, $1, 'document', 'E doc under D folder')`,
    [folderD, userD, wsTeam, childE, userE],
  );

  // Blobs: one shared with E's personal workspace, one sole-owned by
  // D; both aged past the GC grace period before erasure.
  const blobDir = await mkdtemp(path.join(tmpdir(), 'dockflow-erasure-blobs-'));
  const store = new LocalBlobStore(blobDir);
  const sharedBlob = await store.put(new TextEncoder().encode(`shared ${suffix}`));
  const soleBlob = await store.put(new TextEncoder().encode(`sole ${suffix}`));
  const aged = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  for (const blob of [sharedBlob, soleBlob]) {
    await pool.query(
      `insert into blobs (sha256, size_bytes, storage_key, created_at)
       values ($1, $2, $3, $4)
       on conflict (sha256) do update set created_at = excluded.created_at`,
      [blob.sha256, blob.sizeBytes, blob.storageKey, aged],
    );
  }
  const versionNodeD = randomUUID();
  const versionNodeE = randomUUID();
  const versionNodeSole = randomUUID();
  await pool.query(
    `insert into nodes (id, owner_id, workspace_id, parent_id, kind, name) values
       ($1, $2, $3, null, 'document', 'D versioned doc'),
       ($4, $5, $6, null, 'document', 'E versioned doc'),
       ($7, $2, $3, null, 'document', 'D sole doc')`,
    [versionNodeD, userD, wsPersonalD, versionNodeE, userE, wsPersonalE, versionNodeSole],
  );
  await pool.query(
    `insert into file_versions (id, node_id, workspace_id, version_no, blob_sha, created_by) values
       ($1, $2, $3, 1, $4, $5),
       ($6, $7, $8, 1, $4, $9),
       ($10, $11, $3, 1, $12, $5)`,
    [
      randomUUID(),
      versionNodeD,
      wsPersonalD,
      sharedBlob.sha256,
      userD,
      randomUUID(),
      versionNodeE,
      wsPersonalE,
      userE,
      randomUUID(),
      versionNodeSole,
      soleBlob.sha256,
    ],
  );

  const erasureWorkspaces = [
    {
      id: wsPersonalD,
      slug: `personal-d-${suffix}`,
      kind: 'personal',
      ownerId: userD,
      memberIds: [userD],
    },
    {
      id: wsTeam,
      slug: `team-${suffix}`,
      kind: 'shared',
      ownerId: userD,
      memberIds: [userD, userE],
    },
    {
      id: wsNeighbours,
      slug: `neighbours-${suffix}`,
      kind: 'shared',
      ownerId: userE,
      memberIds: [userE, userD],
    },
  ];
  const refused = planAccountErasure({
    userId: userD,
    email: emailD,
    confirmEmail: emailD,
    effectiveRole: 'member',
    otherAccountCount: 1,
    workspaces: erasureWorkspaces,
  });
  check(
    'account erasure refuses shared-owner without transfer',
    'refusals' in refused &&
      refused.refusals.some((refusal) => refusal.code === 'shared-workspace-owner'),
  );
  const planned = planAccountErasure({
    userId: userD,
    email: emailD,
    confirmEmail: emailD,
    effectiveRole: 'member',
    otherAccountCount: 1,
    workspaces: erasureWorkspaces,
    transfers: [{ workspaceId: wsTeam, toUserId: userE }],
  });
  if (!('plan' in planned)) throw new Error('account erasure plan refused unexpectedly');
  const accountErased = await db.transaction((tx) =>
    eraseAccountData(tx, { userId: userD, email: emailD, plan: planned.plan }),
  );
  check(
    'account erasure counts sessions, tokens and Keychain secrets',
    accountErased.counts.sessions === 1 &&
      accountErased.counts.mcpTokens === 1 &&
      accountErased.counts.keychainVaults === 1 &&
      accountErased.counts.keychainItems === 1 &&
      accountErased.counts.keychainShares === 1 &&
      accountErased.reparentedNeighbourNodes === 1,
    JSON.stringify(accountErased.counts),
  );
  const afterAccount = await pool.query(
    `select
       (select count(*)::int from "user" where id = $1) as user_rows,
       (select count(*)::int from session where user_id = $1) as session_rows,
       (select count(*)::int from mcp_tokens where user_id = $1) as token_rows,
       (select count(*)::int from keychain_vaults where user_id = $1) as vault_rows,
       (select count(*)::int from keychain_items where user_id = $1) as item_rows,
       (select count(*)::int from verification where identifier = $2) as verification_rows,
       (select count(*)::int from idempotency_keys where actor_id = $1) as idempotency_rows,
       (select count(*)::int from workspaces where id = $3) as personal_rows,
       (select owner_id from workspaces where id = $4) as team_owner,
       (select role from workspace_members where workspace_id = $4 and user_id = $5) as team_e_role,
       (select count(*)::int from workspace_members where user_id = $1) as membership_rows,
       (select count(*)::int from workspaces where id = $6) as neighbour_ws_rows,
       (select parent_id from nodes where id = $7) as child_parent,
       (select count(*)::int from audit_events where entity_id = $4::text and user_id is null) as audit_rows,
       (select count(*)::int from outbox_events where user_id = $1) as outbox_rows`,
    [userD, emailD, wsPersonalD, wsTeam, userE, wsNeighbours, childE],
  );
  const accountCounts = afterAccount.rows[0] as Record<string, unknown>;
  check(
    'account erasure hard-deletes account, neighbours and audit survive',
    accountCounts.user_rows === 0 &&
      accountCounts.session_rows === 0 &&
      accountCounts.token_rows === 0 &&
      accountCounts.vault_rows === 0 &&
      accountCounts.item_rows === 0 &&
      accountCounts.verification_rows === 0 &&
      accountCounts.idempotency_rows === 0 &&
      accountCounts.personal_rows === 0 &&
      accountCounts.team_owner === userE &&
      accountCounts.team_e_role === 'owner' &&
      accountCounts.membership_rows === 0 &&
      accountCounts.neighbour_ws_rows === 1 &&
      accountCounts.child_parent === null &&
      accountCounts.audit_rows === 1 &&
      accountCounts.outbox_rows === 0,
    JSON.stringify(accountCounts),
  );

  // Blob GC proof: the shared blob keeps E's reference and bytes;
  // the sole-owned blob, now unreferenced past grace, is collected.
  await runBlobGc(db, store, { graceMs: 7 * 24 * 60 * 60 * 1000 });
  const blobRows = await pool.query('select sha256 from blobs where sha256 in ($1, $2)', [
    sharedBlob.sha256,
    soleBlob.sha256,
  ]);
  check(
    'blob GC keeps shared blob, collects sole-owned past grace',
    blobRows.rows.length === 1 &&
      blobRows.rows[0]?.sha256 === sharedBlob.sha256 &&
      (await store.head(sharedBlob.sha256)) !== null &&
      (await store.head(soleBlob.sha256)) === null,
  );
  await rm(blobDir, { recursive: true, force: true });
} finally {
  await pool
    .query('delete from "user" where id in ($1, $2, $3, $4, $5)', [
      userA,
      userB,
      userC,
      userD,
      userE,
    ])
    .catch(() => undefined);
  await pool.query(`drop owned by ${role}`).catch(() => undefined);
  await pool.query(`drop role if exists ${role}`).catch(() => undefined);
  await pool.end();
}

if (failures > 0) {
  console.error(`workspace-rls-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('workspace-rls-smoke: all checks passed');
