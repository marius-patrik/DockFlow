import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns, getTableName } from 'drizzle-orm';
import * as schema from '../../../packages/server/src/db/schema';
import {
  WORKSPACE_BACKFILL_TABLES,
  WORKSPACE_CONTRACT_TABLES,
  WORKSPACE_PARENT_BACKFILL_TABLES,
} from '../../../packages/server/src/db/workspace-backfill-sql';
import { WORKSPACE_STAMP_SQL } from '../../../packages/server/src/db/workspace-stamp-sql';
import { hasContractMarker } from '../../scripts/has-contract-marker';
import { migrationGateFailures } from '../../scripts/migration-gate-failures';

/**
 * DB workspace_id NOT NULL flip (PLAN row 21, issue #322): the
 * serving host reported zero nulls, migration 0026 landed DEFAULT
 * NULL first (Drizzle keeps `workspaceId` insert-optional under
 * `.notNull()`), and migration 0038 flipped the 25 contract tables
 * to literal NOT NULL. This gate proves the flipped state: every
 * contract column is NOT NULL + DEFAULT NULL, audit/outbox stay
 * nullable and default-free, every workspace-owned table has a
 * stamp trigger resolving an omitted/null `workspace_id` to the
 * row owner's personal workspace, and the flip journals after
 * dev's 0037 (renumbered from 0033 at merge; it also flips
 * db_export_schedules, created in 0032).
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const contractNames = WORKSPACE_CONTRACT_TABLES.map(({ table }) => table).sort();
const parentNames = WORKSPACE_PARENT_BACKFILL_TABLES.map(({ table }) => table);
// System-nullable parents (outbox_deliveries, ADR-0039) carry no
// DEFAULT NULL: their workspace is null exactly for system events.
const defaultParentNames = WORKSPACE_PARENT_BACKFILL_TABLES.filter(
  ({ systemNullable }) => !systemNullable,
).map(({ table }) => table);

function workspaceIdColumns(): Map<string, { notNull: boolean; hasDefault: boolean }> {
  const byTable = new Map<string, { notNull: boolean; hasDefault: boolean }>();
  for (const value of Object.values(schema)) {
    try {
      const columns = getTableColumns(value as never);
      const workspaceId = Object.values(columns).find(
        (column) => (column as { name: string }).name === 'workspace_id',
      ) as { notNull: boolean; hasDefault: boolean } | undefined;
      if (workspaceId) byTable.set(getTableName(value as never), workspaceId);
    } catch {
      // Non-table exports (validators, constants) are not tables.
    }
  }
  return byTable;
}

describe('workspace_id NOT NULL flip (row 21)', () => {
  test('contract columns carry DEFAULT NULL, audit/outbox stay default-free', () => {
    const byTable = workspaceIdColumns();
    const withDefault = [...byTable.entries()]
      .filter(([, column]) => column.hasDefault)
      .map(([table]) => table)
      .sort();
    // idempotency_keys is a post-registry contract column carrying
    // the same DEFAULT NULL (literal NOT NULL, writer supplies it);
    // db_export_schedules joined the contract registry with the flip.
    expect(withDefault).toEqual(
      [...contractNames, ...defaultParentNames, 'idempotency_keys', 'pdf_annotations'].sort(),
    );
    for (const table of contractNames) {
      expect(byTable.get(table)?.notNull, table).toBe(true);
    }
    expect(byTable.get('audit_events')?.notNull).toBe(false);
    expect(byTable.get('outbox_events')?.notNull).toBe(false);
    expect(byTable.get('audit_events')?.hasDefault).toBe(false);
    expect(byTable.get('outbox_events')?.hasDefault).toBe(false);
  });

  test('stamp triggers cover every workspace-owned table exactly', () => {
    const triggered = [...WORKSPACE_STAMP_SQL.matchAll(/create trigger (\w+)_stamp_workspace_id/g)]
      .map((match) => match[1]!)
      .sort();
    expect(triggered).toEqual(
      [...WORKSPACE_BACKFILL_TABLES.map(({ table }) => table), ...parentNames].sort(),
    );
  });

  test('migration 0026 sets only the default, on contract tables exactly', () => {
    const migration = readFileSync(
      path.join(root, 'packages/server/src/db/migrations/0026_workspace-id-default-null.sql'),
      'utf8',
    );
    const defaulted = [
      ...migration.matchAll(/ALTER TABLE "(\w+)" ALTER COLUMN "workspace_id" SET DEFAULT null;/g),
    ]
      .map((match) => match[1]!)
      .sort();
    // db_export_schedules is created in 0032, after this migration;
    // its DEFAULT NULL + NOT NULL land in the 0038 flip.
    expect(defaulted).toEqual(
      contractNames.filter((table) => table !== 'db_export_schedules' && table !== 'media_assets'),
    );
    const notNullAlters = [
      ...migration.matchAll(/ALTER TABLE "\w+" ALTER COLUMN "workspace_id" SET NOT NULL;/g),
    ];
    expect(notNullAlters).toEqual([]);
    expect(migrationGateFailures(migration)).toEqual([]);
  });

  test('migration 0039 flip passes the migration safety gate', () => {
    const flip = readFileSync(
      path.join(root, 'packages/server/src/db/migrations/0039_workspace_id_not_null.sql'),
      'utf8',
    );
    expect(hasContractMarker(flip)).toBe(true);
    expect(migrationGateFailures(flip)).toEqual([]);
    const journal = JSON.parse(
      readFileSync(path.join(root, 'packages/server/src/db/migrations/meta/_journal.json'), 'utf8'),
    ) as { entries: { idx: number; tag: string }[] };
    const tags = journal.entries.map((entry) => entry.tag);
    expect(tags.indexOf('0039_workspace_id_not_null')).toBe(
      tags.indexOf('0037_chat-seq-not-null') + 2,
    );
    expect(journal.entries.map((entry) => entry.idx)).toEqual(
      journal.entries.map((_, index) => index),
    );
  });
});
