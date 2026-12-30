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
  WORKSPACE_OWNER_BACKFILL_SQL,
  WORKSPACE_PARENT_BACKFILL_TABLES,
} from '../../../packages/server/src/db/workspace-backfill-sql';
import {
  WORKSPACE_OWNER_STAMP_SQL,
  WORKSPACE_PARENT_STAMP_SQL,
  WORKSPACE_STAMP_SQL,
} from '../../../packages/server/src/db/workspace-stamp-sql';

/**
 * DB slice 5 contract phase (PLAN row 21, issue #322): the stamp
 * trigger fills a null `workspace_id` from the row owner's personal
 * workspace on every workspace-owned table, contract tables carry a
 * validated `workspace_id is not null` CHECK, and the backfill job
 * reports NOT NULL readiness. Cross-tenant behaviour (each row stamps
 * its own owner's workspace, explicit shared workspaces preserved,
 * system audit rows stay null) is exercised against real Postgres in
 * the slice verification; these gates pin the wiring.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0019_workspace-stamp-contract.sql'),
  'utf8',
);
const expandMigration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0029_tenant_fk_children_workspace.sql'),
  'utf8',
);
const outboxMigration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0030_outbox_deliveries_workspace.sql'),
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

describe('workspace_id contract CHECKs (row 21)', () => {
  test('contract tables are the registry minus audit/outbox', () => {
    expect(WORKSPACE_CONTRACT_TABLES).toHaveLength(24);
    const names = WORKSPACE_CONTRACT_TABLES.map(({ table }) => table);
    expect(names).toEqual(
      WORKSPACE_BACKFILL_TABLES.map(({ table }) => table).filter(
        (table) => table !== 'audit_events' && table !== 'outbox_events',
      ),
    );
  });

  test('schema models the not-null check on contract tables only', () => {
    const byTable = checkNamesByTable();
    for (const { table } of WORKSPACE_CONTRACT_TABLES) {
      expect(byTable.get(table)).toContain(`${table}_workspace_id_not_null`);
    }
    // Audit/outbox keep exactly their pre-contract checks: nullable by design.
    expect(byTable.get('audit_events')).toEqual([
      'audit_events_actor_type',
      'audit_events_schema_version_positive',
      'audit_events_metadata_size_cap',
    ]);
    expect(byTable.get('outbox_events')).toEqual([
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
    expect(migration).toContain(WORKSPACE_OWNER_STAMP_SQL.trim());
    expect(migration).toContain(WORKSPACE_OWNER_BACKFILL_SQL.trim());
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

  test('db:push converges owner stamp+backfill before, full set after', () => {
    const dbPush = readFileSync(path.join(root, '.dev/scripts/db-push.ts'), 'utf8');
    // Pre-push runs the owner set (child columns may not exist yet);
    // post-push runs the full stamp+backfill including the children.
    expect(dbPush.split('WORKSPACE_OWNER_STAMP_SQL').length - 1).toBeGreaterThanOrEqual(2);
    expect(dbPush.split('WORKSPACE_OWNER_BACKFILL_SQL').length - 1).toBeGreaterThanOrEqual(2);
    expect(dbPush.split('WORKSPACE_STAMP_SQL').length - 1).toBeGreaterThanOrEqual(2);
    expect(dbPush.split('WORKSPACE_BACKFILL_SQL').length - 1).toBeGreaterThanOrEqual(2);
    expect(dbPush).toContain('has_workspace_id');
  });
});

describe('parent-derived workspace_id expand (row 9)', () => {
  test('registry names the parent-derived children and their defining parents', () => {
    expect(WORKSPACE_PARENT_BACKFILL_TABLES).toEqual([
      { table: 'chat_messages', parentColumn: 'conversation_id', parentTable: 'conversations' },
      {
        table: 'music_playlist_items',
        parentColumn: 'playlist_id',
        parentTable: 'music_playlists',
      },
      {
        table: 'video_playlist_items',
        parentColumn: 'playlist_id',
        parentTable: 'video_playlists',
      },
      {
        table: 'music_podcast_bookmarks',
        parentColumn: 'episode_id',
        parentTable: 'music_podcast_episodes',
      },
      {
        table: 'user_active_host',
        parentColumn: 'host_id',
        parentTable: 'ssh_hosts',
        fallbackOwnerColumn: 'user_id',
      },
      {
        table: 'outbox_deliveries',
        parentColumn: 'event_id',
        parentTable: 'outbox_events',
        systemNullable: true,
      },
    ]);
  });

  test('every child gets a parent stamp trigger and a parent backfill update', () => {
    for (const {
      table,
      parentColumn,
      parentTable,
      fallbackOwnerColumn,
    } of WORKSPACE_PARENT_BACKFILL_TABLES) {
      expect(WORKSPACE_PARENT_STAMP_SQL).toContain(
        `create trigger ${table}_stamp_workspace_id ` +
          `before insert or update of workspace_id, ${parentColumn}` +
          `${fallbackOwnerColumn ? `, ${fallbackOwnerColumn}` : ''} on ${table} ` +
          `for each row execute function dockflow_private.stamp_workspace_id_from_parent(` +
          `'${parentTable}', '${parentColumn}', '${fallbackOwnerColumn ?? ''}')`,
      );
      expect(WORKSPACE_BACKFILL_SQL).toContain(
        `update ${table} set workspace_id = p.workspace_id from ${parentTable} p ` +
          `where p.id = ${table}.${parentColumn}`,
      );
    }
    // The nullable-parent fallback fills Local rows from the owner.
    expect(WORKSPACE_BACKFILL_SQL).toContain('where w.owner_id = user_active_host.user_id');
    expect(WORKSPACE_PARENT_STAMP_SQL).toContain('security definer');
    // ADR-0039: system-nullable parent transitions propagate into
    // existing deliveries.
    expect(WORKSPACE_PARENT_STAMP_SQL).toContain(
      'create trigger outbox_events_propagate_workspace_id_to_outbox_deliveries ' +
        'after update of workspace_id on outbox_events ' +
        'for each row execute function ' +
        'dockflow_private.propagate_workspace_id_to_children(' +
        "'outbox_deliveries', 'event_id')",
    );
  });

  test('schema carries the column and a workspace-leading index per child', () => {
    const byTable = new Map<string, { columns: string[]; indexes: string[] }>();
    for (const value of Object.values(schema)) {
      try {
        const config = getTableConfig(value as never);
        byTable.set(getTableName(value as never), {
          columns: config.columns.map((column) => column.name),
          indexes: config.indexes.map((index) => index.config.name),
        });
      } catch {
        // Non-table exports are not tables.
      }
    }
    for (const { table } of WORKSPACE_PARENT_BACKFILL_TABLES) {
      expect(byTable.get(table)?.columns, table).toContain('workspace_id');
      expect(byTable.get(table)?.indexes, table).toContain(`${table}_workspace_idx`);
    }
  });

  test('migration 0029 adds the five child columns, then stamps and backfills', () => {
    expect(expandMigration).toContain('-- expand:');
    const firstColumnAt = expandMigration.indexOf('ADD COLUMN IF NOT EXISTS "workspace_id"');
    const stampAt = expandMigration.indexOf('stamp_workspace_id_from_parent()');
    const backfillAt = expandMigration.indexOf('update chat_messages set workspace_id');
    expect(firstColumnAt).toBeGreaterThan(-1);
    expect(stampAt).toBeGreaterThan(firstColumnAt);
    expect(backfillAt).toBeGreaterThan(stampAt);
    for (const { table } of WORKSPACE_PARENT_BACKFILL_TABLES.filter(
      ({ systemNullable }) => !systemNullable,
    )) {
      expect(expandMigration).toContain(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "workspace_id" uuid`,
      );
      expect(expandMigration).toContain(`CREATE INDEX IF NOT EXISTS "${table}_workspace_idx"`);
    }
  });

  test('migration 0030 adds outbox_deliveries workspace, stamps and backfills verbatim', () => {
    expect(outboxMigration).toContain('-- expand:');
    expect(outboxMigration).toContain(WORKSPACE_STAMP_SQL.trim());
    expect(outboxMigration).toContain(WORKSPACE_BACKFILL_SQL.trim());
    const columnAt = outboxMigration.indexOf(
      'ALTER TABLE "outbox_deliveries" ADD COLUMN IF NOT EXISTS "workspace_id" uuid',
    );
    const stampAt = outboxMigration.indexOf('stamp_workspace_id_from_parent()');
    const backfillAt = outboxMigration.indexOf('update outbox_deliveries set workspace_id');
    expect(columnAt).toBeGreaterThan(-1);
    expect(stampAt).toBeGreaterThan(columnAt);
    expect(backfillAt).toBeGreaterThan(stampAt);
    expect(outboxMigration).toContain(
      'CREATE INDEX IF NOT EXISTS "outbox_deliveries_workspace_idx"',
    );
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

  test('parent-derived children fill from their parent and gate readiness', async () => {
    const nulls = new Map<string, number>([
      ['chat_messages', 4],
      ['user_active_host', 2],
    ]);
    const query = async (text: string, params?: unknown[]) => {
      if (text.startsWith('select count(*)')) {
        const table = /from (\w+) where workspace_id is null/.exec(text)?.[1] ?? '';
        return { rows: [{ nulls: nulls.get(table) ?? 0, exempt: 0 }] };
      }
      const update = /^update (\w+) set workspace_id = (p\.workspace_id|w\.id)/.exec(text);
      if (update) {
        const table = update[1] ?? '';
        const batch = Number(params?.[0] ?? 0);
        // user_active_host rows here are Local (host null): the parent
        // update fills none, the owner fallback fills them.
        const fillable =
          table === 'user_active_host' && update[2] === 'p.workspace_id'
            ? 0
            : (nulls.get(table) ?? 0);
        const changed = Math.min(batch, fillable);
        nulls.set(table, (nulls.get(table) ?? 0) - changed);
        return { rows: [], rowCount: changed };
      }
      return { rows: [] };
    };
    const report = await runWorkspaceBackfill(query, { batchSize: 3 });
    expect(report.ready).toBe(true);
    expect(report.tables.find(({ table }) => table === 'chat_messages')).toMatchObject({
      contract: true,
      nullsBefore: 4,
      nullsAfter: 0,
      updated: 4,
    });
    expect(report.tables.find(({ table }) => table === 'user_active_host')).toMatchObject({
      contract: true,
      nullsBefore: 2,
      nullsAfter: 0,
      updated: 2,
    });
    expect(report.tables).toHaveLength(
      WORKSPACE_BACKFILL_TABLES.length + WORKSPACE_PARENT_BACKFILL_TABLES.length,
    );
  });

  test('system-nullable deliveries gate on exempt-only nulls (ADR-0039)', async () => {
    // 5 null deliveries: 2 belong to tenant events (fillable), 3 to
    // system events (exempt, stay null). Readiness passes once the
    // tenant ones fill; a check-only run before filling refuses.
    const state = { nulls: 5, exempt: 3 };
    const query = async (text: string, params?: unknown[]) => {
      if (text.startsWith('select count(*)')) {
        const table = /from (\w+) where/.exec(text)?.[1] ?? '';
        return {
          rows: [
            table === 'outbox_deliveries'
              ? { nulls: state.nulls, exempt: state.exempt }
              : { nulls: 0, exempt: 0 },
          ],
        };
      }
      if (text.startsWith('update outbox_deliveries')) {
        const changed = Math.min(Number(params?.[0] ?? 0), state.nulls - state.exempt);
        state.nulls -= changed;
        return { rows: [], rowCount: changed };
      }
      return { rows: [] };
    };
    const before = await runWorkspaceBackfill(query, { checkOnly: true });
    expect(before.ready).toBe(false);
    const report = await runWorkspaceBackfill(query, { batchSize: 10 });
    expect(report.ready).toBe(true);
    expect(report.tables.find(({ table }) => table === 'outbox_deliveries')).toMatchObject({
      contract: true,
      nullsBefore: 5,
      nullsAfter: 3,
      exemptNulls: 3,
      updated: 2,
    });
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
    // Registry tables (contract + audit/outbox) get backfill + stamp;
    // the rest already carry a literal NOT NULL workspace_id (doc/file
    // history, membership, invites), so no backfill can ever be owed.
    // A new workspace_id table must join one side in the same change —
    // otherwise it silently produces nulls the NOT NULL flip would
    // later choke on.
    const alreadyNotNull = [
      'doc_snapshots',
      'doc_updates',
      'doc_versions',
      'file_versions',
      'media_derivatives',
      'workspace_invites',
      'workspace_members',
    ];
    const classified = new Map<string, boolean>();
    for (const { table } of WORKSPACE_BACKFILL_TABLES) classified.set(table, false);
    // Parent-derived children (row 9 expand) backfill from their parent.
    for (const { table } of WORKSPACE_PARENT_BACKFILL_TABLES) classified.set(table, false);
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
