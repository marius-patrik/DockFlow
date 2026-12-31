import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns, getTableName } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import * as schema from '../../../packages/server/src/db/schema';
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
import { tsStructure } from '../../scripts/ts-structure';

/**
 * DB slice 5 contract phase (PLAN row 21, issue #322): the stamp
 * trigger fills a null `workspace_id` from the row owner's personal
 * workspace on every workspace-owned table, contract tables carry a
 * literal `SET NOT NULL` + `DEFAULT NULL` (migration 0038, gated on
 * the serving host reporting zero nulls across all 27 workspace
 * tables), and the backfill job reports convergence. Cross-tenant behaviour (each row stamps
 * its own owner's workspace, explicit shared workspaces preserved,
 * system audit rows stay null) is exercised against real Postgres in
 * the slice verification; these gates pin the wiring.
 */

/**
 * The media-derivative segment-blob term joined the storage
 * reconcile after migrations 0019/0029/0039/0046 were written;
 * db:push and the storage reconcile job carry it, so verbatim
 * migration comparisons scope those three lines out.
 */
function withoutSegmentStorage(sql: string): string {
  const lines = sql.split('\n');
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i + 1]?.includes("metadata->'segments'")) {
      i += 2;
      continue;
    }
    kept.push(lines[i] ?? '');
  }
  return kept.join('\n');
}

/**
 * Namespaces (0064) qualified app tables and widened the pinned
 * search_path; migrations before it carry the public-era form, so
 * verbatim comparisons against them scope the qualification out.
 */
function publicEra(sql: string): string {
  return sql
    .replaceAll('SET search_path = app, auth, system, public, pg_temp;\n', '')
    .replaceAll('app.workspaces', 'public.workspaces')
    .replaceAll('app.workspace_members', 'public.workspace_members')
    .replaceAll(
      'set search_path = app, auth, system, public, pg_temp',
      'set search_path = public, pg_temp',
    )
    .replaceAll(
      "execute format('select workspace_id, true from %I where id = $1'",
      "execute format('select workspace_id, true from public.%I where id = $1'",
    )
    .replaceAll(
      "execute format('update %I set workspace_id = $1 where %I = $2'",
      "execute format('update public.%I set workspace_id = $1 where %I = $2'",
    );
}

const root = path.join(import.meta.dir, '..', '..', '..');
// The HLS segment-blob term joined the storage_bytes recompute with
// media_assets (0066); historical migrations carry the backfill SQL
// without it, so verbatim comparisons scope the 3-line term out.
const stripHlsSegments = (sql: string): string =>
  sql.replace(
    /\n {2}\+ coalesce\(\(select sum\(b\.size_bytes\) from media_derivatives md\n {4}cross join lateral jsonb_array_elements\(coalesce\(md\.metadata->'segments', '\[\]'::jsonb\)\) seg\n {4}join blobs b on b\.sha256 = seg->>'sha256' where md\.workspace_id = w\.id\), 0\)/,
    '',
  );
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0019_workspace-stamp-contract.sql'),
  'utf8',
);
const expandMigration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0029_tenant_fk_children_workspace.sql'),
  'utf8',
);
const outboxMigration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0046_outbox_deliveries_workspace.sql'),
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
    expect(WORKSPACE_BACKFILL_TABLES).toHaveLength(28);
  });

  test('stamp only fills nulls, from the row owner personal workspace', () => {
    expect(WORKSPACE_STAMP_SQL).toContain('security definer');
    expect(WORKSPACE_STAMP_SQL).toContain("row_json ->> 'workspace_id' is not null");
    expect(WORKSPACE_STAMP_SQL).toContain('w.owner_id = row_owner_id');
    expect(WORKSPACE_STAMP_SQL).toContain("w.kind = 'personal'");
    expect(WORKSPACE_STAMP_SQL).toContain('insert into app.workspace_members');
  });
});

describe('workspace_id NOT NULL contract (row 21)', () => {
  test('contract tables are the registry minus audit/outbox', () => {
    expect(WORKSPACE_CONTRACT_TABLES).toHaveLength(26);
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
      expect(
        (checks.get(table) ?? []).filter((name) => name.endsWith('_workspace_id_not_null')),
      ).toEqual([]);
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
    const segments = migrationSegments(migration);
    expect(segments[0]?.comments[0]).toBe(
      '-- contract: workspace_id stamp trigger + validated not-null CHECKs (row 21).',
    );
    // Owner stamp segment first, owner backfill second, then exactly
    // the ADD + VALIDATE pair per contract table, in registry order.
    // db_export_schedules is created in 0032, after this migration;
    // its stamp trigger ships in 0032 and its flip in 0033, so the
    // verbatim builders are scoped to the tables existing here.
    const preExport = (sql: string) =>
      publicEra(
        sql
          .split('\n')
          .filter((line) => !line.includes('db_export_schedules') && !line.includes('media_assets'))
          .join('\n'),
      );
    expect(segments[0]?.body).toBe(preExport(WORKSPACE_OWNER_STAMP_SQL).trim());
    expect(segments[1]?.body).toBe(
      withoutSegmentStorage(preExport(WORKSPACE_OWNER_BACKFILL_SQL)).trim(),
    );
    expect(segments.slice(2).map((segment) => segment.body)).toEqual(
      WORKSPACE_CONTRACT_TABLES.filter(
        ({ table }) => table !== 'db_export_schedules' && table !== 'media_assets',
      ).flatMap(({ table }) => [
        `ALTER TABLE "${table}" ADD CONSTRAINT "${table}_workspace_id_not_null" ` +
          `CHECK ("${table}"."workspace_id" is not null) NOT VALID;`,
        `ALTER TABLE "${table}" VALIDATE CONSTRAINT "${table}_workspace_id_not_null";`,
      ]),
    );
  });

  test('db:push converges owner stamp+backfill before, full set after', () => {
    const dbPush = tsStructure(readFileSync(path.join(root, '.dev/scripts/db-push.ts'), 'utf8'));
    // Pre-push runs the owner set (child columns may not exist yet);
    // post-push runs the full stamp+backfill including the children.
    expect(dbPush.callArgs.filter((arg) => arg.includes('workspace-'))).toEqual([
      "import('../../packages/server/src/db/workspace-backfill-sql')",
      "import('../../packages/server/src/db/workspace-stamp-sql')",
    ]);
    expect(
      dbPush.callArgs.filter((arg) => arg.startsWith('pool.query(') && arg.includes('WORKSPACE_')),
    ).toEqual([
      'pool.query(WORKSPACE_BACKFILL_SQL)',
      'pool.query(WORKSPACE_SETTINGS_RLS_SQL)',
      'pool.query(WORKSPACE_STAMP_SQL)',
      'pool.query(scoped(WORKSPACE_OWNER_BACKFILL_SQL))',
      'pool.query(scoped(WORKSPACE_OWNER_STAMP_SQL))',
    ]);
    expect(dbPush.stringLiterals.filter((literal) => literal.includes('has_workspace_id'))).toEqual(
      ["and column_name = 'workspace_id') as has_workspace_id"],
    );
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
          indexes: config.indexes.map((index) => index.config.name ?? ''),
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

  test('migration 0038 backfills, asserts zero nulls, then flips', () => {
    const flip = readFileSync(
      path.join(root, 'packages/server/src/db/migrations/0039_workspace_id_not_null.sql'),
      'utf8',
    );
    expect(flip.split('-- contract:')).toHaveLength(2);
    // 0039 predates outbox_deliveries joining the parent backfill
    // registry (0046) and media_assets (0066); scope those later
    // lines out of the verbatim SQL.
    const preOutbox = withoutSegmentStorage(WORKSPACE_BACKFILL_SQL)
      .split('\n')
      .filter((line) => !line.includes('outbox_deliveries') && !line.includes('media_assets'))
      .join('\n');
    expect(flip.split(preOutbox.trim())).toHaveLength(2);
    const contractNames = WORKSPACE_CONTRACT_TABLES.map(({ table }) => table)
      .filter((table) => table !== 'media_assets')
      .sort();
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
    const lines = flip.split('\n').map((line) => line.trim());
    const at = (needle: string) => lines.findIndex((line) => line.includes(needle));
    const lastAt = (needle: string) => {
      for (let i = lines.length - 1; i >= 0; i--) {
        if (lines[i]?.includes(needle)) return i;
      }
      return -1;
    };
    expect(at('insert into workspaces')).toBeGreaterThanOrEqual(0);
    expect(at('insert into workspaces')).toBeLessThan(at('RAISE EXCEPTION'));
    expect(lastAt('RAISE EXCEPTION')).toBeLessThan(at('ALTER TABLE'));
    for (const table of contractNames) {
      const setAt = at(`ALTER TABLE "${table}" ALTER COLUMN "workspace_id" SET NOT NULL`);
      const dropAt = at(`conname = '${table}_workspace_id_not_null'`);
      expect(dropAt, table).toBeGreaterThan(setAt);
    }
    // Exactly the contract tables are altered: audit/outbox stay
    // nullable by design.
    expect(
      [...flip.matchAll(/ALTER TABLE "(\w+)" ALTER COLUMN "workspace_id" SET NOT NULL;/g)]
        .map((match) => match[1]!)
        .sort(),
    ).toEqual(contractNames);
  });

  test('migration 0029 adds the columns, then stamps and backfills verbatim', () => {
    const segments = migrationSegments(expandMigration);
    expect(segments[0]?.comments[0]).toBe(
      '-- expand: parent-derived workspace_id on the composite-FK children',
    );
    // Exact segment sequence: add-column per child, FK guard per
    // child, workspace index per child, then stamp, backfill and
    // the RLS refresh verbatim.
    const addColumns = segments.slice(0, 5).map((segment) => segment.body);
    expect(addColumns).toEqual(
      [
        'chat_messages',
        'music_playlist_items',
        'music_podcast_bookmarks',
        'user_active_host',
        'video_playlist_items',
      ].map((table) => `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "workspace_id" uuid;`),
    );
    const fkNames = segments
      .slice(5, 10)
      .map((segment) => segment.body.match(/conname = '([^']+)'/)?.[1]);
    expect(fkNames).toEqual(
      WORKSPACE_PARENT_BACKFILL_TABLES.filter(({ systemNullable }) => !systemNullable)
        .map(({ table }) => `${table}_workspace_id_workspaces_id_fk`)
        .sort((a, b) => {
          const order = [
            'chat_messages',
            'music_playlist_items',
            'music_podcast_bookmarks',
            'user_active_host',
            'video_playlist_items',
          ];
          return (
            order.indexOf(a.split('_workspace_id')[0] ?? '') -
            order.indexOf(b.split('_workspace_id')[0] ?? '')
          );
        }),
    );
    const indexNames = segments
      .slice(10, 15)
      .map((segment) => segment.body.match(/CREATE INDEX IF NOT EXISTS "([^"]+)"/)?.[1]);
    expect(indexNames).toEqual([
      'chat_messages_workspace_idx',
      'music_playlist_items_workspace_idx',
      'music_podcast_bookmarks_workspace_idx',
      'user_active_host_workspace_idx',
      'video_playlist_items_workspace_idx',
    ]);
    // Segments 15/16 are the stamp/backfill SQL as of 0029 (five
    // children). The current constants additionally carry
    // db_export_schedules (0032), the system-nullable
    // outbox_deliveries stamp + parent propagation (0043); scope
    // those later additions out and the remainder is verbatim.
    const asOf0029 = (sql: string) => {
      const lines = sql.split('\n');
      const kept: string[] = [];
      let inPropagate = false;
      for (const line of lines) {
        if (line.includes('create or replace function dockflow_private.propagate_')) {
          inPropagate = true;
        }
        if (inPropagate) {
          if (line.startsWith('grant execute on function dockflow_private.propagate_')) {
            inPropagate = false;
          }
          continue;
        }
        if (
          line.includes('db_export_schedules') ||
          line.includes('outbox_deliveries') ||
          line.includes('media_assets')
        )
          continue;
        kept.push(line);
      }
      return stripHlsSegments(kept.join('\n'));
    };
    // Stamp segment: the parent-stamp function itself gained the
    // parent_found distinction for system-nullable children (0043),
    // so 0029's copy differs in that function; every trigger it
    // creates is still in the current constant, and vice versa for
    // the non-system-nullable children.
    for (const { table } of WORKSPACE_PARENT_BACKFILL_TABLES.filter(
      ({ systemNullable }) => !systemNullable,
    )) {
      expect(segments[15]?.body).toContain(`create trigger ${table}_stamp_workspace_id`);
      expect(WORKSPACE_STAMP_SQL).toContain(`create trigger ${table}_stamp_workspace_id`);
    }
    expect(segments[16]?.body).toBe(withoutSegmentStorage(asOf0029(WORKSPACE_BACKFILL_SQL)).trim());
    expect(segments[17]?.comments[0]).toBe(
      '-- RLS enforcement refresh: re-apply the canonical enforcement SQL',
    );
    expect(segments).toHaveLength(18);
  });

  test('migration 0046 adds outbox_deliveries workspace, stamps and backfills verbatim', () => {
    const segments = migrationSegments(outboxMigration);
    expect(segments).toHaveLength(5);
    expect(segments[0]?.comments).toContain(
      '-- expand: parent-derived workspace_id on outbox_deliveries',
    );
    expect(segments[0]?.body).toBe(
      'ALTER TABLE "outbox_deliveries" ADD COLUMN IF NOT EXISTS "workspace_id" uuid;',
    );
    expect(segments[2]?.body).toBe(
      'CREATE INDEX IF NOT EXISTS "outbox_deliveries_workspace_idx" ON "outbox_deliveries" USING btree ("workspace_id","event_id");',
    );
    // Column + index land before the verbatim stamp and backfill SQL.
    // 0046 predates media_assets (0066) and namespaces (0064); scope
    // those later additions out, the remainder is verbatim.
    const asOf0046 = (sql: string) =>
      publicEra(
        sql
          .split('\n')
          .filter((line) => !line.includes('media_assets'))
          .join('\n'),
      );
    expect(segments[3]?.body).toBe(asOf0046(WORKSPACE_STAMP_SQL).trim());
    expect(segments[4]?.body).toBe(asOf0046(withoutSegmentStorage(WORKSPACE_BACKFILL_SQL)).trim());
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
    // Contract registry tables and the doc/file-history, membership
    // and invite tables carry a literal NOT NULL workspace_id;
    // audit/outbox stay nullable by design. A new workspace_id table
    // must join one side in the same change — otherwise it silently
    // produces nulls outside the stamp/backfill registry.
    const alreadyNotNull = [
      'cad_projects',
      'conversation_participants',
      'doc_snapshots',
      'doc_updates',
      'doc_versions',
      'documents',
      'file_versions',
      'git_refs',
      'git_repos',
      'idempotency_keys',
      'media_derivatives',
      'node_comments',
      'node_shares',
      'node_tags',
      'oauth_authorization_codes',
      'oauth_grants',
      'oauth_refresh_tokens',
      'pdf_annotations',
      'share_links',
      'sheet_cells',
      'sheet_tabs',
      'sheets',
      'tags',
      'workspace_invites',
      'workspace_members',
      'workspace_settings',
    ];
    // System tables with a nullable workspace_id by design (jobs:
    // system jobs belong to no tenant, FK set-null on erasure;
    // mcp_tokens: null binding = account-wide token, cascade on
    // workspace delete) are neither backfilled nor stamped; writers
    // supply it or leave null.
    const systemNullable = ['jobs', 'mcp_tokens'];
    // Self-stamped contract tables created after the registry froze
    // (db_export_schedules: writer stamps the owner's personal
    // workspace, its creating migration carries the stamp trigger +
    // not-null CHECK, so no backfill can ever be owed).
    const selfStamped = ['db_export_schedules'];
    const classified = new Map<string, boolean>();
    for (const table of systemNullable) classified.set(table, false);
    for (const table of selfStamped) classified.set(table, false);
    for (const { table } of WORKSPACE_BACKFILL_TABLES) classified.set(table, false);
    // Parent-derived children (row 9 expand) backfill from their parent.
    for (const { table } of WORKSPACE_PARENT_BACKFILL_TABLES) classified.set(table, false);
    // Contract tables flipped to literal NOT NULL (migration 0038).
    for (const { table } of WORKSPACE_CONTRACT_TABLES) classified.set(table, true);
    classified.set('audit_events', false);
    classified.set('outbox_events', false);
    // MCP tokens bind to a workspace optionally (migration 0031):
    // an unbound token carries null workspace_id + null role.
    classified.set('mcp_tokens', false);
    for (const table of alreadyNotNull) classified.set(table, true);
    // Optional-binding tables: workspace_id is a nullable restriction
    // the owner chose (mcp_tokens null = account-wide token), never a
    // tenant stamp — backfilling it would silently bind every token.
    for (const table of ['mcp_tokens']) classified.set(table, false);
    // db_export_schedules (0032, born with stamp trigger + not-null
    // CHECK) joined the contract registry and flipped to literal
    // NOT NULL with the rest in migration 0038 — classified true
    // via WORKSPACE_CONTRACT_TABLES above.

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
