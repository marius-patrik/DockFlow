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
import { tsStructure } from '../../scripts/ts-structure';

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

/** Migration split into statement-breakpoint segments, each with
 * its leading `--` comments separated from the SQL body. */
function migrationSegments(text: string): { comments: string[]; body: string }[] {
  return text.split('--> statement-breakpoint').map((chunk) => {
    const lines = chunk.split('\n');
    const comments = lines.filter((line) => line.startsWith('--'));
    const body = lines
      .filter((line) => !line.startsWith('--'))
      .join('\n')
      .trim();
    return { comments, body };
  });
}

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
    const segments = migrationSegments(migration);
    expect(segments[0]?.comments[0]).toBe(
      '-- contract: workspace_id stamp trigger + validated not-null CHECKs (row 21).',
    );
    // Stamp segment first, backfill second, then exactly the
    // ADD + VALIDATE pair per contract table, in registry order.
    expect(segments[0]?.body).toBe(WORKSPACE_STAMP_SQL.trim());
    expect(segments[1]?.body).toBe(WORKSPACE_BACKFILL_SQL.trim());
    expect(segments.slice(2).map((segment) => segment.body)).toEqual(
      WORKSPACE_CONTRACT_TABLES.flatMap(({ table }) => [
        `ALTER TABLE "${table}" ADD CONSTRAINT "${table}_workspace_id_not_null" ` +
          `CHECK ("${table}"."workspace_id" is not null) NOT VALID;`,
        `ALTER TABLE "${table}" VALIDATE CONSTRAINT "${table}_workspace_id_not_null";`,
      ]),
    );
  });

  test('db:push converges stamp+backfill before and after the push', () => {
    const dbPush = tsStructure(readFileSync(path.join(root, '.dev/scripts/db-push.ts'), 'utf8'));
    expect(dbPush.callArgs).toContain("import('../../packages/server/src/db/workspace-stamp-sql')");
    expect(dbPush.callArgs).toContain('pool.query(WORKSPACE_STAMP_SQL)');
    expect(dbPush.callArgs).toContain('pool.query(WORKSPACE_BACKFILL_SQL)');
    expect(dbPush.stringLiterals).toContain(
      "and column_name = 'workspace_id') as has_workspace_id",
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
      'doc_updates',
      'doc_versions',
      'file_versions',
      'media_derivatives',
      'workspace_invites',
      'workspace_members',
    ];
    const classified = new Map<string, boolean>();
    for (const { table } of WORKSPACE_BACKFILL_TABLES) classified.set(table, false);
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
