import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns, getTableName } from 'drizzle-orm';
import { collectDbObservability } from '../../../packages/server/src/database/collect-db-observability';
import {
  APPEND_ONLY_SQL,
  APPEND_ONLY_TABLES,
} from '../../../packages/server/src/db/append-only-sql';
import * as schema from '../../../packages/server/src/db/schema';
import {
  WORKSPACE_BACKFILL_SQL,
  WORKSPACE_BACKFILL_TABLES,
  WORKSPACE_OWNER_BACKFILL_SQL,
  WORKSPACE_PARENT_BACKFILL_TABLES,
} from '../../../packages/server/src/db/workspace-backfill-sql';
import { DOC_VERSION_THROTTLE_MS } from '../../../packages/server/src/doc-log';
import { settingsCacheKey } from '../../../packages/server/src/settings-cache';
import { shouldRecordDocVersion } from '../../../packages/server/src/should-record-doc-version';

/**
 * DB rows 21/23/25/27 (database.md §4/§17/§21, slice 5 workspace_id
 * backfill): expand-phase workspace_id on every workspace-owned
 * table, personal-workspace backfill SQL carried verbatim by the
 * migration, append-only history tables + guards, settings cache keys
 * with the workspace segment, per-workspace storage observability.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0016_workspace-backfill-doc-log.sql'),
  'utf8',
);

describe('workspace_id expand (row 27)', () => {
  test('every backfill-registry table carries a nullable workspace_id column', () => {
    const tables = new Map<string, string[]>();
    for (const value of Object.values(schema)) {
      try {
        const columns = getTableColumns(value as never);
        tables.set(
          getTableName(value as never),
          Object.values(columns).map((c) => (c as { name: string }).name),
        );
      } catch {
        // Non-table exports (validators, constants) are not tables.
      }
    }
    for (const { table } of WORKSPACE_BACKFILL_TABLES) {
      expect(tables.get(table)).toContain('workspace_id');
    }
    for (const { table } of WORKSPACE_PARENT_BACKFILL_TABLES) {
      expect(tables.get(table)).toContain('workspace_id');
    }
    expect(tables.get('workspaces')).toContain('kind');
    expect(tables.get('workspaces')).toContain('storage_bytes');
    expect(tables.get('doc_updates')).toContain('content_hash');
    expect(tables.get('doc_versions')).toContain('blob_sha');
    expect(tables.get('outbox_events')).toContain('request_id');
  });

  test('backfill creates personal workspaces, fills nulls, reconciles storage', () => {
    expect(WORKSPACE_BACKFILL_SQL).toContain("'personal'");
    expect(WORKSPACE_BACKFILL_SQL).toContain('insert into workspace_members');
    for (const { table, ownerColumn } of WORKSPACE_BACKFILL_TABLES) {
      expect(WORKSPACE_BACKFILL_SQL).toContain(
        `update ${table} set workspace_id = w.id from workspaces w ` +
          `where w.owner_id = ${table}.${ownerColumn}`,
      );
      expect(WORKSPACE_BACKFILL_SQL).toContain(`${table}.workspace_id is null`);
    }
    for (const { table, parentColumn, parentTable } of WORKSPACE_PARENT_BACKFILL_TABLES) {
      expect(WORKSPACE_BACKFILL_SQL).toContain(
        `update ${table} set workspace_id = p.workspace_id from ${parentTable} p ` +
          `where p.id = ${table}.${parentColumn}`,
      );
    }
    expect(WORKSPACE_BACKFILL_SQL).toContain('update workspaces w set storage_bytes');
    expect(WORKSPACE_BACKFILL_SQL).toContain('from doc_versions dv');
  });

  test('migration 0014 is additive and carries backfill + guards verbatim', () => {
    // Parsed segments: created tables, then the backfill and
    // append-only SQL as the final two segment bodies, verbatim.
    const segments = migration.split('--> statement-breakpoint').map((chunk) =>
      chunk
        .split('\n')
        .filter((line) => !line.startsWith('--'))
        .join('\n')
        .trim(),
    );
    const created = segments.flatMap((body) =>
      [...body.matchAll(/CREATE TABLE "([^"]+)"/g)].map((match) => match[1]),
    );
    expect(created).toEqual(['doc_updates', 'doc_versions']);
    // db_export_schedules (0032) and the HLS segment storage term
    // (row 28) postdate this migration; scope the verbatim builder
    // to the shape existing here.
    const preExport = (sql: string) =>
      sql
        .replace(
          /\n {2}\+ coalesce\(\(select sum\(b\.size_bytes\) from media_derivatives md\n {4}cross join lateral jsonb_array_elements\(coalesce\(md\.metadata->'segments', '\[\]'::jsonb\)\) seg\n {4}join blobs b on b\.sha256 = seg->>'sha256' where md\.workspace_id = w\.id\), 0\)/,
          '',
        )
        .split('\n')
        .filter((line) => !line.includes('db_export_schedules') && !line.includes('media_assets'))
        .join('\n');
    expect(segments.at(-2)).toBe(preExport(WORKSPACE_OWNER_BACKFILL_SQL).trim());
    // 0016 carries the guards for the tables that existed then; the
    // doc_snapshots guard arrived with its table in 0028.
    const triggers = (sql: string) =>
      [...sql.matchAll(/create trigger (\w+)/g)].map((match) => match[1]);
    expect(triggers(migration)).toEqual(
      APPEND_ONLY_TABLES.filter((t) => t.table !== 'doc_snapshots').map(
        (t) => `${t.table}_append_only`,
      ),
    );
    const snapshots = readFileSync(
      path.join(root, 'packages/server/src/db/migrations/0028_doc_snapshots.sql'),
      'utf8',
    );
    expect(triggers(snapshots)).toEqual(['doc_snapshots_append_only']);
  });
});

describe('append-only history (row 25)', () => {
  test('guard refuses update/delete, allows actor nulling and audited purge', () => {
    for (const { table, nullableActorColumns } of APPEND_ONLY_TABLES) {
      expect(APPEND_ONLY_SQL).toContain(
        `create trigger ${table}_append_only before update or delete on ${table}`,
      );
      expect(APPEND_ONLY_SQL).toContain(`dockflow_append_only_guard('${nullableActorColumns}')`);
    }
    expect(APPEND_ONLY_SQL).toContain("current_setting('app.append_only_purge', true)");
    expect(APPEND_ONLY_SQL).toContain('refuses DELETE');
    expect(APPEND_ONLY_SQL).toContain('refuses UPDATE');
  });

  test('doc version throttle: first and named record, autosave waits', () => {
    const now = new Date('2026-12-29T12:00:00Z');
    expect(shouldRecordDocVersion({ lastVersionAt: null, now })).toBe(true);
    expect(
      shouldRecordDocVersion({
        lastVersionAt: new Date(now.getTime() - DOC_VERSION_THROTTLE_MS + 1),
        now,
      }),
    ).toBe(false);
    expect(
      shouldRecordDocVersion({
        lastVersionAt: new Date(now.getTime() - DOC_VERSION_THROTTLE_MS),
        now,
      }),
    ).toBe(true);
    expect(shouldRecordDocVersion({ lastVersionAt: now, now, name: 'Release' })).toBe(true);
  });
});

describe('caching + observability wiring (rows 23/21)', () => {
  test('settings cache key carries tenant and workspace segments', () => {
    expect(settingsCacheKey('user-1', 'ws-9')).toBe('settings:v1:ws:ws-9:user-1:self');
  });

  test('per-workspace storage maps into the observability snapshot', async () => {
    const query = async (text: string) => {
      if (text.includes('pg_stat_activity')) {
        return {
          rows: [{ connections: 5, max_connections: 100, long_transactions: 0, lock_waits: 0 }],
        };
      }
      if (text.includes('storage_bytes')) {
        return {
          rows: [
            {
              workspace_id: 'ws-1',
              kind: 'personal',
              storage_bytes: '4096',
              total_bytes: '6144',
              versions: '3',
            },
            {
              workspace_id: 'ws-2',
              kind: 'shared',
              storage_bytes: '2048',
              total_bytes: '6144',
              versions: '1',
            },
          ],
        };
      }
      if (text.includes('pg_stat_user_tables')) return { rows: [{ live: 10, dead: 0 }] };
      if (text.includes('pg_stat_database')) return { rows: [{ hit: 10, read: 0 }] };
      if (text.includes('outbox_events')) return { rows: [{ oldest_seconds: null, pending: 0 }] };
      return { rows: [] };
    };
    const snapshot = await collectDbObservability({
      query,
      pool: { total: 1, idle: 1, waiting: 0 },
    });
    expect(snapshot.workspaceStorageBytes).toBe(6144);
    expect(snapshot.workspaceStorage).toEqual([
      { workspaceId: 'ws-1', kind: 'personal', storageBytes: 4096, versions: 3 },
      { workspaceId: 'ws-2', kind: 'shared', storageBytes: 2048, versions: 1 },
    ]);
  });
});
