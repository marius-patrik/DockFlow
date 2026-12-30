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
 * every contract table (workspace_id NOT NULL since migration 0038)
 * gets ENABLE RLS plus a membership policy that fails closed on an
 * unset principal and pins to `app.workspace_id` when set — the
 * shard-key context. FORCE stays off until the host role flip and
 * GUC wiring land together. Cross-tenant behaviour against real
 * Postgres is `.dev/scripts/tenant-rls-smoke.ts`; these gates pin
 * the wiring, the migration verbatim-identity and journal validity.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const poolQueryConstants = (source: string): string[] =>
  [...source.matchAll(/pool\.query\(([A-Z][A-Z0-9_]+)\)/g)].map((match) => match[1]!);

const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0040_tenant_rls_policies.sql'),
  'utf8',
);

describe('tenant RLS policies (rows 9/47)', () => {
  test('policy set is exactly the 26 contract tables', () => {
    expect(TENANT_RLS_TABLES).toEqual(WORKSPACE_CONTRACT_TABLES.map(({ table }) => table));
    expect(TENANT_RLS_TABLES).toHaveLength(26);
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

  test('migration 0039 carries the builder SQL verbatim and journals cleanly', () => {
    expect(
      migration.split(
        TENANT_RLS_SQL.trim()
          .replaceAll('app.%I', 'public.%I')
          .replaceAll("schemaname = 'app'", "schemaname = 'public'")
          .replace(", 'media_assets'", ''),
      ),
    ).toHaveLength(2);
    const journal = parseMigrationJournal(
      readFileSync(path.join(root, 'packages/server/src/db/migrations/meta/_journal.json'), 'utf8'),
    );
    expect(journal.map((entry) => entry.tag).filter((tag) => tag.startsWith('0040_'))).toEqual([
      '0040_tenant_rls_policies',
    ]);
  });

  test('db:push converges the same policies after drizzle-kit', () => {
    const push = readFileSync(path.join(root, '.dev/scripts/db-push.ts'), 'utf8');
    const calls = poolQueryConstants(push);
    expect(calls.slice(calls.indexOf('APPEND_ONLY_SQL'))).toEqual([
      'APPEND_ONLY_SQL',
      'LEGACY_NODE_ID_SQL',
      'TENANT_RLS_SQL',
      'AUDIT_OUTBOX_RLS_SQL',
      'SHARE_RLS_SQL',
      'CONVERSATION_PARTICIPANT_BACKFILL_SQL',
      'NODE_SHARING_RLS_SQL',
      'METADATA_RLS_SQL',
      'NODE_SUBTYPES_RLS_SQL',
      'WORKSPACE_SETTINGS_RLS_SQL',
      'SEARCH_EMBEDDING_HNSW_SQL',
      'NODE_COMMENTS_TAGS_RLS_SQL',
      'MEDIA_ASSET_SQL',
      'MEDIA_ASSET_BACKFILL_SQL',
    ]);
  });
});
