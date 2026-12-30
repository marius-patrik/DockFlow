import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseMigrationJournal } from '../../../packages/server/src/db/migrate';
import {
  TENANT_RLS_SQL,
  TENANT_RLS_TABLES,
  tenantRlsPolicyName,
} from '../../../packages/server/src/db/tenant-rls-sql';
import { WORKSPACE_CONTRACT_TABLES } from '../../../packages/server/src/db/workspace-backfill-sql';

/**
 * Tenant-table RLS expand (PLAN rows 9/47, database.md §2/§15/§19):
 * every contract table (workspace_id NOT NULL since migration 0032)
 * gets ENABLE RLS plus a membership policy that fails closed on an
 * unset principal and pins to `app.workspace_id` when set — the
 * shard-key context. FORCE stays off until the host role flip and
 * GUC wiring land together. Cross-tenant behaviour against real
 * Postgres is `.dev/scripts/tenant-rls-smoke.ts`; these gates pin
 * the wiring, the migration verbatim-identity and journal validity.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0033_tenant_rls_policies.sql'),
  'utf8',
);

describe('tenant RLS policies (rows 9/47)', () => {
  test('policy set is exactly the 24 contract tables', () => {
    expect(TENANT_RLS_TABLES).toEqual(WORKSPACE_CONTRACT_TABLES.map(({ table }) => table));
    expect(TENANT_RLS_TABLES).toHaveLength(24);
    for (const table of TENANT_RLS_TABLES) {
      expect(TENANT_RLS_SQL).toContain(`'${table}'`);
      expect(tenantRlsPolicyName(table)).toBe(`${table}_tenant_member_all`);
    }
  });

  test('policy requires membership and pins the shard-key GUC, fail-closed', () => {
    expect(TENANT_RLS_SQL).toContain(
      "dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null)",
    );
    expect(TENANT_RLS_SQL).toContain(
      "(select nullif(current_setting('app.workspace_id', true), '')::uuid)",
    );
    expect(TENANT_RLS_SQL).toContain('enable row level security');
    expect(TENANT_RLS_SQL).toContain('as permissive for all to public using (%s) with check (%s)');
    // Expand phase is ENABLE-only (owner bypass remains until the
    // host role flip + GUC wiring); the smoke proves the non-owner
    // role is bound while the owner path still writes.
  });

  test('migration 0033 carries the builder SQL verbatim and journals cleanly', () => {
    expect(migration).toContain(TENANT_RLS_SQL.trim());
    const journal = parseMigrationJournal(
      readFileSync(path.join(root, 'packages/server/src/db/migrations/meta/_journal.json'), 'utf8'),
    );
    expect(journal.map((entry) => entry.tag)).toContain('0033_tenant_rls_policies');
  });

  test('db:push converges the same policies after drizzle-kit', () => {
    const push = readFileSync(path.join(root, '.dev/scripts/db-push.ts'), 'utf8');
    expect(push).toContain('TENANT_RLS_SQL');
    expect(push.indexOf('TENANT_RLS_SQL')).toBeGreaterThan(push.indexOf('APPEND_ONLY_SQL'));
  });
});
