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
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';
import { configuredRoleNames } from '../../packages/server/src/database/configured-role-names';
import { rlsEnforcementSql } from '../../packages/server/src/db/rls-enforcement-sql';
import { resolveNodeAccess } from '../../packages/server/src/node-permissions';
import { eraseWorkspaceData, exportWorkspaceData } from '../../packages/server/src/workspace-data';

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
const wsA = randomUUID();
const wsB = randomUUID();
const role = `dockflow_rls_test_${process.pid}`;
const inviteToken = `invite-${randomUUID()}`;
const inviteHash = createHash('sha256').update(inviteToken).digest('hex');

const pool = new Pool({ connectionString: databaseUrl });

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
      where relnamespace = 'public'::regnamespace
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
  const db = drizzle(pool);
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
    `insert into search_chunks (user_id, workspace_id, entity_type, entity_id, chunk_index, title, body)
     values ($1, $2, 'document', $3, 0, 'erase', 'erase body')`,
    [userA, wsErase, nodeErase],
  );
  await pool.query(
    `insert into audit_events (workspace_id, user_id, actor_type, actor_id, action, entity_type, entity_id)
     values ($1, $2, 'user', $2, 'workspace.erased', 'workspace', $1::text)`,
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
} finally {
  await pool
    .query('delete from "user" where id in ($1, $2, $3)', [userA, userB, userC])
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
