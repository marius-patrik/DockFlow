import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns, getTableName } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import * as schema from '../../../packages/client/src/db/schema';
import { runWorkspaceBackfill } from '../../../packages/server/src/db/workspace-backfill-job';
import {
  WORKSPACE_BACKFILL_SQL,
  WORKSPACE_BACKFILL_TABLES,
  WORKSPACE_CONTRACT_TABLES,
} from '../../../packages/server/src/db/workspace-backfill-sql';
import { WORKSPACE_STAMP_SQL } from '../../../packages/server/src/db/workspace-stamp-sql';

/**
 * DB slice 5 contract phase (PLAN row 21, issue #322): the stamp
 * trigger fills a null `workspace_id` from the row owner's personal
 * workspace on every workspace-owned table, contract tables carry a
 * literal `SET NOT NULL` + `DEFAULT NULL` (migration 0028, gated on
 * the serving host reporting zero nulls across all 26 workspace
 * tables), and the backfill job reports convergence. Cross-tenant behaviour (each row stamps
 * its own owner's workspace, explicit shared workspaces preserved,
 * system audit rows stay null) is exercised against real Postgres in
 * the slice verification; these gates pin the wiring.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0019_workspace-stamp-contract.sql'),
  'utf8',
);

function checkNamesByTable(): Map<string, string[]> {
  const byTable = new Map<string, string[]>();
  for (const value of Object.values(schema)) {
    try {
      const config = getTableConfig(value as never);
      byTable.set(
        getTableName(value as never),
        config.checks.map((entry) => entry.name),
      );
    } catch {
      // Non-table exports (validators, constants) are not tables.
    }
  }
  return byTable;
}

describe('workspace_id stamp trigger (row 21)', () => {
  test('every workspace-owned table gets a stamp trigger keyed on its owner column', () => {
    for (const { table, ownerColumn } of WORKSPACE_BACKFILL_TABLES) {
      expect(WORKSPACE_STAMP_SQL).toContain(
        `create trigger ${table}_stamp_workspace_id ` +
          `before insert or update of workspace_id, ${ownerColumn} on ${table} ` +
          `for each row execute function dockflow_private.stamp_workspace_id('${ownerColumn}')`,
      );
    }
    expect(WORKSPACE_BACKFILL_TABLES).toHaveLength(26);
  });

  test('stamp only fills nulls, from the row owner personal workspace', () => {
    expect(WORKSPACE_STAMP_SQL).toContain('security definer');
    expect(WORKSPACE_STAMP_SQL).toContain("row_json ->> 'workspace_id' is not null");
    expect(WORKSPACE_STAMP_SQL).toContain('w.owner_id = row_owner_id');
    expect(WORKSPACE_STAMP_SQL).toContain("w.kind = 'personal'");
    expect(WORKSPACE_STAMP_SQL).toContain('insert into public.workspace_members');
  });
});

describe('workspace_id NOT NULL contract (row 21)', () => {
  test('contract tables are the registry minus audit/outbox', () => {
    expect(WORKSPACE_CONTRACT_TABLES).toHaveLength(24);
    const names = WORKSPACE_CONTRACT_TABLES.map(({ table }) => table);
    expect(names).toEqual(
      WORKSPACE_BACKFILL_TABLES.map(({ table }) => table).filter(
        (table) => table !== 'audit_events' && table !== 'outbox_events',
      ),
    );
  });

  test('schema is NOT NULL + DEFAULT NULL on contract tables only', () => {
    const checks = checkNamesByTable();
    const columns = new Map<string, { notNull: boolean; hasDefault: boolean }>();
    for (const value of Object.values(schema)) {
      try {
        const workspaceId = Object.values(getTableColumns(value as never)).find(
          (column) => (column as { name: string }).name === 'workspace_id',
        ) as { notNull: boolean; hasDefault: boolean } | undefined;
        if (workspaceId) columns.set(getTableName(value as never), workspaceId);
      } catch {
        // Non-table exports (validators, constants) are not tables.
      }
    }
    for (const { table } of WORKSPACE_CONTRACT_TABLES) {
      // NOT NULL with DEFAULT NULL: insert-optional in Drizzle, the
      // stamp trigger resolves the default before NOT NULL checks.
      expect(columns.get(table), table).toMatchObject({ notNull: true, hasDefault: true });
      expect(checks.get(table) ?? []).not.toContain(`${table}_workspace_id_not_null`);
    }
    // Audit/outbox stay nullable, default-free, with exactly their
    // pre-contract checks: system actors have no workspace.
    expect(columns.get('audit_events')).toMatchObject({ notNull: false, hasDefault: false });
    expect(columns.get('outbox_events')).toMatchObject({ notNull: false, hasDefault: false });
    expect(checks.get('audit_events')).toEqual([
      'audit_events_actor_type',
      'audit_events_schema_version_positive',
      'audit_events_metadata_size_cap',
    ]);
    expect(checks.get('outbox_events')).toEqual([
      'outbox_events_attempts_nonnegative',
      'outbox_events_status',
      'outbox_events_delivered_consistent',
      'outbox_events_dead_letter_consistent',
      'outbox_events_claim_consistent',
      'outbox_events_schema_version_positive',
      'outbox_events_payload_size_cap',
    ]);
  });

  test('migration 0019 stamps, backfills, then validates each CHECK', () => {
    expect(migration).toContain('-- contract:');
    expect(migration).toContain(WORKSPACE_STAMP_SQL.trim());
    expect(migration).toContain(WORKSPACE_BACKFILL_SQL.trim());
    const stampAt = migration.indexOf('stamp_workspace_id()');
    const backfillAt = migration.indexOf('insert into workspaces (id, owner_id, name, slug, kind)');
    const firstCheckAt = migration.indexOf('ADD CONSTRAINT');
    expect(stampAt).toBeGreaterThan(-1);
    expect(backfillAt).toBeGreaterThan(stampAt);
    expect(firstCheckAt).toBeGreaterThan(backfillAt);
    for (const { table } of WORKSPACE_CONTRACT_TABLES) {
      expect(migration).toContain(
        `ALTER TABLE "${table}" ADD CONSTRAINT "${table}_workspace_id_not_null" ` +
          `CHECK ("${table}"."workspace_id" is not null) NOT VALID`,
      );
      expect(migration).toContain(
        `ALTER TABLE "${table}" VALIDATE CONSTRAINT "${table}_workspace_id_not_null"`,
      );
    }
  });

  test('migration 0028 backfills, asserts zero nulls, then flips', () => {
    const flip = readFileSync(
      path.join(root, 'packages/server/src/db/migrations/0028_workspace_id_not_null.sql'),
      'utf8',
    );
    expect(flip).toContain('-- contract:');
    expect(flip).toContain(WORKSPACE_BACKFILL_SQL.trim());
    const contractNames = WORKSPACE_CONTRACT_TABLES.map(({ table }) => table).sort();
    const asserted = [
      ...flip.matchAll(/RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in (\w+)'/g),
    ]
      .map((match) => match[1]!)
      .sort();
    expect(asserted).toEqual(contractNames);
    for (const verb of ['SET DEFAULT null', 'SET NOT NULL']) {
      const altered = [
        ...flip.matchAll(
          new RegExp(`ALTER TABLE "(\\w+)" ALTER COLUMN "workspace_id" ${verb};`, 'g'),
        ),
      ]
        .map((match) => match[1]!)
        .sort();
      expect(altered, verb).toEqual(contractNames);
    }
    const dropped = [
      ...flip.matchAll(
        /conname = '(\w+)_workspace_id_not_null' AND conrelid = '"\1"'::regclass AND contype = 'c'\) THEN ALTER TABLE "\1" DROP CONSTRAINT "\1_workspace_id_not_null";/g,
      ),
    ]
      .map((match) => match[1]!)
      .sort();
    expect(dropped).toEqual(contractNames);
    // Backfill first, every assertion before the first ALTER, and each
    // interim CHECK drops only after its table's SET NOT NULL: no
    // invariant gap, and a replay converges (idempotent backfill,
    // asserts pass, SET NOT NULL idempotent, CHECK drop guarded on
    // contype='c' so it can never remove the NOT NULL constraint
    // PostgreSQL 17+ records under the same name).
    expect(flip.indexOf('insert into workspaces')).toBeLessThan(flip.indexOf('RAISE EXCEPTION'));
    expect(flip.lastIndexOf('RAISE EXCEPTION')).toBeLessThan(flip.indexOf('ALTER TABLE'));
    for (const table of contractNames) {
      const setAt = flip.indexOf(
        `ALTER TABLE "${table}" ALTER COLUMN "workspace_id" SET NOT NULL;`,
      );
      const dropAt = flip.indexOf(`conname = '${table}_workspace_id_not_null'`);
      expect(dropAt, table).toBeGreaterThan(setAt);
    }
    // Audit/outbox are never altered: nullable by design.
    expect(flip).not.toContain('ALTER TABLE "audit_events"');
    expect(flip).not.toContain('ALTER TABLE "outbox_events"');
  });

  test('db:push converges stamp+backfill before and after the push', () => {
    const dbPush = readFileSync(path.join(root, '.dev/scripts/db-push.ts'), 'utf8');
    const stampUses = dbPush.split('WORKSPACE_STAMP_SQL').length - 1;
    expect(stampUses).toBeGreaterThanOrEqual(3);
    expect(dbPush).toContain('has_workspace_id');
  });
});

describe('workspace backfill job (row 21)', () => {
  test('chunked fill reaches readiness and reports exempt system rows', async () => {
    const nulls = new Map<string, number>([
      ['diagrams', 7],
      ['audit_events', 3],
    ]);
    const query = async (text: string, params?: unknown[]) => {
      if (text.startsWith('select count(*)')) {
        const table = /from (\w+) where/.exec(text)?.[1] ?? '';
        const count = nulls.get(table) ?? 0;
        return { rows: [{ nulls: count, exempt: table === 'audit_events' ? 3 : 0 }] };
      }
      const update = /^update (\w+) set/.exec(text);
      if (update) {
        const table = update[1] ?? '';
        const batch = Number(params?.[0] ?? 0);
        const fillable = table === 'audit_events' ? 0 : (nulls.get(table) ?? 0);
        const changed = Math.min(batch, fillable);
        nulls.set(table, (nulls.get(table) ?? 0) - changed);
        return { rows: [], rowCount: changed };
      }
      return { rows: [] };
    };
    const report = await runWorkspaceBackfill(query, { batchSize: 3 });
    expect(report.ready).toBe(true);
    const diagrams = report.tables.find(({ table }) => table === 'diagrams');
    expect(diagrams).toMatchObject({ nullsBefore: 7, nullsAfter: 0, updated: 7, batches: 3 });
    const audit = report.tables.find(({ table }) => table === 'audit_events');
    expect(audit).toMatchObject({ contract: false, nullsAfter: 3, exemptNulls: 3 });
  });

  test('check-only counts without writing and reports not-ready', async () => {
    const writes: string[] = [];
    const query = async (text: string) => {
      if (!text.startsWith('select count(*)')) writes.push(text);
      const table = /from (\w+) where/.exec(text)?.[1] ?? '';
      return { rows: [{ nulls: table === 'nodes' ? 2 : 0, exempt: 0 }] };
    };
    const report = await runWorkspaceBackfill(query, { checkOnly: true });
    expect(writes).toEqual([]);
    expect(report.ready).toBe(false);
    expect(report.tables.find(({ table }) => table === 'nodes')?.nullsAfter).toBe(2);
  });
});

describe('workspace_id registry classification (row 49)', () => {
  test('every schema table with workspace_id is classified exactly once', () => {
    // Contract registry tables and the doc/file-history, membership
    // and invite tables carry a literal NOT NULL workspace_id;
    // audit/outbox stay nullable by design. A new workspace_id table
    // must join one side in the same change — otherwise it silently
    // produces nulls outside the stamp/backfill registry.
    const alreadyNotNull = [
      'doc_updates',
      'doc_versions',
      'file_versions',
      'media_derivatives',
      'workspace_invites',
      'workspace_members',
    ];
    const classified = new Map<string, boolean>();
    for (const { table } of WORKSPACE_CONTRACT_TABLES) classified.set(table, true);
    classified.set('audit_events', false);
    classified.set('outbox_events', false);
    for (const table of alreadyNotNull) classified.set(table, true);

    const seen = new Map<string, boolean>();
    for (const value of Object.values(schema)) {
      try {
        const columns = getTableColumns(value as never);
        const workspaceId = Object.values(columns).find(
          (column) => (column as { name: string }).name === 'workspace_id',
        ) as { notNull: boolean } | undefined;
        if (workspaceId) seen.set(getTableName(value as never), workspaceId.notNull);
      } catch {
        // Non-table exports (validators, constants) are not tables.
      }
    }
    expect([...seen.keys()].sort()).toEqual([...classified.keys()].sort());
    for (const [table, notNull] of classified) {
      expect(seen.get(table)).toBe(notNull);
    }
  });
});
