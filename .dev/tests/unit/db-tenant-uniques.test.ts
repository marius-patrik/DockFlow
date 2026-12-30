import { describe, expect, test } from 'bun:test';
import { getTableName } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import * as authSchema from '../../../packages/server/src/db/auth-schema';
import * as schema from '../../../packages/server/src/db/schema';
import {
  TENANT_FK_INVENTORY,
  TENANT_FK_PARENTS,
  TENANT_FLIP_TABLES,
  UNIQUE_INVENTORY,
} from '../../../packages/server/src/db/tenant-uniques';
import {
  runTenantUniquesAudit,
  TENANT_AUDIT_CHECKS,
} from '../../../packages/server/src/db/tenant-uniques-audit';
import {
  buildTenantUniquesSql,
  TENANT_UNIQUES_SQL,
} from '../../../packages/server/src/db/tenant-uniques-sql';

/**
 * DB per-tenant uniques + composite tenant FK preparation (PLAN row 9,
 * database.md §2 boxes 2–3). The flip itself rides the workspace_id
 * NOT NULL flip (row 21, host-gated), so this gate proves everything
 * closable ahead of it: the inventory classifies every unique, owner/
 * composite PK and tenant-parent FK in the live Drizzle schema exactly
 * once, the dedupe audit reports collisions/cross-tenant rows through
 * its real runner, and the prepared flip SQL asserts before it alters,
 * creates before it drops, and replays as a no-op. The parent-derived
 * children gained `workspace_id` in the row 9 expand phase and
 * `outbox_deliveries` in migration 0033 (ADR-0039) and the
 * participants/sharing tables (migration 0052), node comments/tags
 * tables (migration 0067) and CAD/git metadata (migration 0071) were
 * born carrying it, so no candidate is blocked: 31 composite-ready,
 * tables (migration 0067) and node subtypes (rows 12-13) were born
 * carrying it, so no candidate is blocked: 41 composite-ready,
 * 2 composite-ready-system-nullable, 2 missing-fk.
 */

interface TableInfo {
  name: string;
  columns: string[];
  hasWorkspace: boolean;
  uniques: Array<{ name: string; columns: string[]; partial: boolean }>;
  primaryKey: string[];
  foreignKeys: Array<{
    name: string;
    columns: string[];
    parent: string;
    onDelete: string | undefined;
  }>;
}

const EXPR_COLUMNS = new Map([
  ['user_email_lower_idx', 'lower(email)'],
  ['nodes_live_parent_lower_name_idx', 'lower(name)'],
  ['layouts_user_name_lower_idx', 'lower(name)'],
]);

function tableInfos(): Map<string, TableInfo> {
  const infos = new Map<string, TableInfo>();
  for (const value of [...Object.values(schema), ...Object.values(authSchema)]) {
    let config: ReturnType<typeof getTableConfig>;
    try {
      config = getTableConfig(value as never);
    } catch {
      continue;
    }
    const name = getTableName(value as never);
    if (infos.has(name)) continue;
    const columns = config.columns.map((column) => column.name);
    const uniques: TableInfo['uniques'] = [
      ...config.uniqueConstraints.map((unique) => ({
        name: unique.name ?? '',
        columns: unique.columns.map((column) => column.name),
        partial: false,
      })),
      ...config.indexes
        .filter((index) => index.config.unique)
        .map((index) => ({
          name: index.config.name ?? '',
          columns: index.config.columns.map(
            (column) =>
              (column as { name?: string }).name ??
              EXPR_COLUMNS.get(index.config.name ?? '') ??
              '?',
          ),
          partial: index.config.where !== undefined,
        })),
      ...config.columns
        .filter((column) => column.isUnique)
        .map((column) => ({
          name: column.uniqueName ?? `${name}_${column.name}_unique`,
          columns: [column.name],
          partial: false,
        })),
    ];
    const compositePk = config.primaryKeys[0]?.columns.map((column) => column.name) ?? [];
    const singlePk = config.columns.filter((column) => column.primary).map((column) => column.name);
    infos.set(name, {
      name,
      columns,
      hasWorkspace: columns.includes('workspace_id'),
      uniques,
      primaryKey: compositePk.length > 0 ? compositePk : singlePk,
      foreignKeys: config.foreignKeys.map((fk) => {
        const reference = fk.reference();
        return {
          name: fk.getName(),
          columns: reference.columns.map((column) => column.name),
          parent: getTableName(reference.foreignTable),
          onDelete: fk.onDelete,
        };
      }),
    });
  }
  return infos;
}

const tables = tableInfos();
const workspaceTables = new Set(
  [...tables.values()].filter((table) => table.hasWorkspace).map((table) => table.name),
);

describe('tenant uniques inventory completeness (row 9)', () => {
  test('measured schema shape: 91 tables, 62 workspace-carrying', () => {
    expect(tables.size).toBe(91);
    expect(workspaceTables.size).toBe(62);
  });

  test('every unique and owner/composite PK is classified exactly once', () => {
    const derived: string[] = [];
    for (const table of tables.values()) {
      for (const unique of table.uniques) derived.push(unique.name);
      const pk = table.primaryKey;
      if (pk.length > 1 || pk[0] === 'user_id' || pk[0] === 'owner_id') {
        derived.push(`${table.name}:pk(${pk.join(',')})`);
      }
    }
    expect(UNIQUE_INVENTORY.map((entry) => entry.name).sort()).toEqual(derived.sort());
    expect(UNIQUE_INVENTORY).toHaveLength(107);
  });

  test('inventory columns and partial predicates match the schema', () => {
    for (const entry of UNIQUE_INVENTORY) {
      const table = tables.get(entry.table);
      expect(table, entry.name).toBeDefined();
      if (entry.name.includes(':pk(')) {
        expect(table?.primaryKey, entry.name).toEqual(entry.columns);
        continue;
      }
      if (entry.disposition === 'promote-to-unique') {
        // Owner-keyed partial unique since migration 0051; the two
        // expression columns are asserted by name here because the
        // schema-config walk cannot spell coalesce/lower.
        expect(entry.columns).toEqual([
          'owner_id',
          "coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)",
          'lower(name)',
        ]);
        const unique = table?.uniques.find((candidate) => candidate.name === entry.name);
        expect(unique?.partial, entry.name).toBe(true);
        continue;
      }
      const unique = table?.uniques.find((candidate) => candidate.name === entry.name);
      expect(unique?.columns, entry.name).toEqual(entry.columns);
      expect(unique?.partial, entry.name).toBe(entry.partialWhere !== undefined);
    }
  });

  test('disposition counts are the measured classification', () => {
    const counts = new Map<string, number>();
    for (const entry of UNIQUE_INVENTORY) {
      counts.set(entry.disposition, (counts.get(entry.disposition) ?? 0) + 1);
    }
    expect(Object.fromEntries([...counts].sort())).toEqual({
      'composite-pk': 11,
      'global-identity': 48,
      'owner-pk': 5,
      'parent-scoped': 26,
      'promote-to-unique': 1,
      'rekey-workspace': 6,
      'tenant-defining': 2,
      'user-scoped': 8,
    });
    for (const entry of UNIQUE_INVENTORY) {
      if (entry.disposition === 'rekey-workspace' || entry.disposition === 'promote-to-unique') {
        expect(entry.newColumns?.[0], entry.name).toBe('workspace_id');
        expect(workspaceTables.has(entry.table), entry.name).toBe(true);
      }
      if (entry.disposition === 'user-scoped') {
        expect(workspaceTables.has(entry.table), entry.name).toBe(false);
      }
    }
  });

  test('every FK to a workspace-carrying parent is classified exactly once', () => {
    const derived: string[] = [];
    for (const table of tables.values()) {
      for (const fk of table.foreignKeys) {
        if (workspaceTables.has(fk.parent)) derived.push(`${table.name}.${fk.columns[0]}`);
      }
    }
    const classified = TENANT_FK_INVENTORY.filter((entry) => entry.currentFkName !== null).map(
      (entry) => `${entry.child}.${entry.column}`,
    );
    expect(classified.sort()).toEqual(derived.sort());
    expect(TENANT_FK_INVENTORY).toHaveLength(45);
  });

  test('FK inventory matches schema reality per disposition', () => {
    for (const entry of TENANT_FK_INVENTORY) {
      const child = tables.get(entry.child);
      expect(child?.columns, entry.child).toContain(entry.column);
      expect(workspaceTables.has(entry.parent), entry.parent).toBe(true);
      const fk = child?.foreignKeys.find((candidate) => candidate.columns[0] === entry.column);
      if (entry.disposition === 'missing-fk') {
        expect(fk, `${entry.child}.${entry.column}`).toBeUndefined();
        expect(child?.hasWorkspace, entry.child).toBe(true);
      } else {
        expect(fk?.name, `${entry.child}.${entry.column}`).toBe(entry.currentFkName ?? '');
        expect(fk?.parent, entry.child).toBe(entry.parent);
        expect(fk?.onDelete, entry.child).toBe(entry.onDelete);
      }
      if (entry.disposition !== 'missing-fk') expect(child?.hasWorkspace).toBe(true);
    }
    expect(TENANT_FK_PARENTS).toEqual([
      'cad_designs',
      'conversations',
      'db_connections',
      'document_states',
      'git_repos',
      'media_assets',
      'music_playlists',
      'music_podcast_episodes',
      'music_podcasts',
      'music_tracks',
      'node_comments',
      'nodes',
      'oauth_grants',
      'outbox_events',
      'sheet_tabs',
      'sheet_workbooks',
      'sheets',
      'ssh_hosts',
      'tags',
      'video_library_items',
      'video_playlists',
    ]);
    expect(TENANT_FLIP_TABLES).toEqual([
      'cad_designs',
      'cad_projects',
      'chat_messages',
      'conversation_participants',
      'conversations',
      'db_connections',
      'db_export_schedules',
      'doc_snapshots',
      'doc_updates',
      'doc_versions',
      'document_states',
      'documents',
      'file_versions',
      'git_refs',
      'git_repos',
      'layouts',
      'media_assets',
      'media_derivatives',
      'music_acquisitions',
      'music_history',
      'music_playlist_items',
      'music_playlists',
      'music_podcast_bookmarks',
      'music_podcast_episodes',
      'music_podcasts',
      'music_stations',
      'music_tracks',
      'node_comments',
      'node_shares',
      'node_tags',
      'nodes',
      'oauth_grants',
      'oauth_refresh_tokens',
      'pdf_annotations',
      'search_chunks',
      'share_links',
      'sheet_cells',
      'sheet_tabs',
      'sheet_workbooks',
      'sheets',
      'ssh_hosts',
      'tags',
      'user_active_host',
      'video_library_items',
      'video_playlist_items',
      'video_playlists',
    ]);
  });
});

describe('tenant uniques dedupe audit (row 9)', () => {
  test('check inventory covers collisions, cross-tenant, orphans, nulls, mismatches', () => {
    const kinds = new Map<string, number>();
    for (const check of TENANT_AUDIT_CHECKS) {
      kinds.set(check.kind, (kinds.get(check.kind) ?? 0) + 1);
    }
    expect(Object.fromEntries([...kinds].sort())).toEqual({
      'cross-tenant': 45,
      'null-workspace': 46,
      'orphan-reference': 2,
      'parent-mismatch': 2,
      'unique-collision': 7,
    });
    const ids = TENANT_AUDIT_CHECKS.map((check) => check.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('clean database reports READY with zero violations', async () => {
    const report = await runTenantUniquesAudit(async () => ({ rows: [] }));
    expect(report.ready).toBe(true);
    expect(report.totalViolations).toBe(0);
    expect(report.checks).toHaveLength(TENANT_AUDIT_CHECKS.length);
  });

  test('collisions report groups, excess rows and samples, and block readiness', async () => {
    let call = 0;
    const report = await runTenantUniquesAudit(async (text) => {
      call += 1;
      // The document_states collision check is the first collision query.
      if (text.includes('"document_states"') && text.includes('group by')) {
        return {
          rows: [
            { detail: 'ws-1|path:a.md', violations: 2, total: 3, groups: 2 },
            { detail: 'ws-1|path:b.md', violations: 1, total: 3, groups: 2 },
          ],
        };
      }
      return { rows: [] };
    });
    expect(call).toBe(TENANT_AUDIT_CHECKS.length);
    expect(report.ready).toBe(false);
    expect(report.totalViolations).toBe(3);
    const collision = report.checks.find(
      (check) => check.id === 'collision:document_states_workspace_file_idx',
    );
    expect(collision?.groups).toBe(2);
    expect(collision?.samples).toEqual([
      { detail: 'ws-1|path:a.md', violations: 2 },
      { detail: 'ws-1|path:b.md', violations: 1 },
    ]);
  });
});

describe('prepared tenant uniques flip SQL (row 9)', () => {
  const sql = TENANT_UNIQUES_SQL;

  test('generator is deterministic', () => {
    expect(buildTenantUniquesSql()).toBe(sql);
  });

  test('every audit check asserts before any DDL runs', () => {
    const firstDdl = sql.indexOf('CREATE UNIQUE INDEX');
    expect(firstDdl).toBeGreaterThan(0);
    for (const check of TENANT_AUDIT_CHECKS) {
      const assertion = sql.indexOf(`tenant uniques flip refused: ${check.id}`);
      expect(assertion, check.id).toBeGreaterThan(0);
      expect(assertion, check.id).toBeLessThan(firstDdl);
    }
    expect(sql).toContain('PostgreSQL 15+ required');
  });

  test('parent UNIQUE(workspace_id, key) indexes cover every FK parent', () => {
    for (const entry of TENANT_FK_INVENTORY) {
      const column = entry.parentColumn ?? 'id';
      expect(sql).toContain(
        `CREATE UNIQUE INDEX IF NOT EXISTS "${entry.parent}_workspace_id_${column}_idx" ON "${entry.parent}" ("workspace_id", "${column}")`,
      );
    }
    expect(TENANT_FK_PARENTS.length).toBeGreaterThan(0);
  });

  test('composite FKs add NOT VALID, validate, then drop the old FK', () => {
    for (const entry of TENANT_FK_INVENTORY) {
      const name = `${entry.child}_workspace_${entry.column}_fk`;
      const add = sql.indexOf(`ADD CONSTRAINT "${name}"`);
      const validate = sql.indexOf(`VALIDATE CONSTRAINT "${name}"`);
      expect(add, name).toBeGreaterThan(0);
      expect(sql.slice(add, add + 400)).toContain(
        `FOREIGN KEY ("workspace_id", "${entry.column}") REFERENCES "${entry.parent}" ("workspace_id", "${entry.parentColumn ?? 'id'}")`,
      );
      expect(validate, name).toBeGreaterThan(add);
      if (entry.disposition === 'composite-ready-system-nullable') {
        // ADR-0039: MATCH SIMPLE composite + retained single-column
        // FK, so system rows pass and orphans still refuse.
        expect(sql.slice(add, add + 400)).toContain(
          'MATCH SIMPLE ON DELETE CASCADE ON UPDATE CASCADE',
        );
      } else if (entry.currentFkName) {
        const drop = sql.indexOf(`DROP CONSTRAINT IF EXISTS "${entry.currentFkName}"`);
        expect(drop, entry.currentFkName).toBeGreaterThan(validate);
      }
    }
    const dispositions = new Map<string, number>();
    for (const entry of TENANT_FK_INVENTORY) {
      dispositions.set(entry.disposition, (dispositions.get(entry.disposition) ?? 0) + 1);
    }
    expect(Object.fromEntries([...dispositions].sort())).toEqual({
      'composite-ready': 41,
      'composite-ready-system-nullable': 2,
      'missing-fk': 2,
    });
    // Exact dropped set: every non-system-nullable FK with a current
    // name drops; the retained MATCH SIMPLE FK is not in the set.
    const dropped = [...sql.matchAll(/DROP CONSTRAINT IF EXISTS "([^"]+)"/g)]
      .map((match) => match[1])
      .filter((name): name is string => name !== undefined)
      .sort();
    const expectedDropped = TENANT_FK_INVENTORY.filter(
      (entry) => entry.disposition !== 'composite-ready-system-nullable' && entry.currentFkName,
    )
      .map((entry) => entry.currentFkName)
      .filter((name): name is string => name !== undefined)
      .sort();
    expect(dropped).toEqual(expectedDropped);
    expect(sql).toContain('ON DELETE SET NULL ("track_id")');
    // file_versions/media_derivatives workspace FKs landed in
    // migration 0057; the flip only swaps their node FK composite.
    expect(sql).toContain('"file_versions_workspace_node_id_fk"');
    expect(sql).toContain('"media_derivatives_workspace_node_id_fk"');
  });

  test('re-keyed uniques create before the owner-scoped index drops', () => {
    for (const entry of UNIQUE_INVENTORY) {
      if (entry.disposition !== 'rekey-workspace' && entry.disposition !== 'promote-to-unique') {
        continue;
      }
      const create = sql.indexOf(`CREATE UNIQUE INDEX IF NOT EXISTS "${entry.newName}"`);
      const drop = sql.indexOf(`DROP INDEX IF EXISTS "${entry.name}"`);
      expect(create, entry.name).toBeGreaterThan(0);
      expect(drop, entry.name).toBeGreaterThan(create);
    }
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "music_stations_workspace_source_external_unique" ' +
        'ON "music_stations" ("workspace_id", "source", "external_id") WHERE external_id <> \'\'',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "nodes_live_workspace_parent_lower_name_idx" ' +
        'ON "nodes" ("workspace_id", "parent_id", lower(name)) NULLS NOT DISTINCT WHERE deleted_at is null',
    );
  });
});
