import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns, getTableName } from 'drizzle-orm';
import * as schema from '../../../packages/client/src/db/schema';
import {
  WORKSPACE_BACKFILL_TABLES,
  WORKSPACE_CONTRACT_TABLES,
  WORKSPACE_PARENT_BACKFILL_TABLES,
} from '../../../packages/server/src/db/workspace-backfill-sql';
import { WORKSPACE_NOT_NULL_SQL } from '../../../packages/server/src/db/workspace-not-null-sql';
import { WORKSPACE_STAMP_SQL } from '../../../packages/server/src/db/workspace-stamp-sql';
import { hasContractMarker, migrationGateFailures } from '../../scripts/db-migration-safety';

/**
 * DB workspace_id NOT NULL flip preparation (PLAN row 21, issue
 * #322). The literal flip stays gated on the serving host reporting
 * zero nulls, so this gate proves everything that makes it safe
 * ahead of time: every contract table's `workspace_id` carries
 * DEFAULT NULL (Drizzle keeps it insert-optional after `.notNull()`
 * lands), every workspace-owned table has a stamp trigger resolving
 * an omitted/null `workspace_id` to the row owner's personal
 * workspace (so no writer path — Drizzle, raw SQL, panel SQL,
 * backup restore — inserts without workspace resolution), migration
 * 0026 applies only the default, and the prepared flip SQL asserts
 * zero nulls before altering and replays cleanly.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const contractNames = WORKSPACE_CONTRACT_TABLES.map(({ table }) => table).sort();
const parentNames = WORKSPACE_PARENT_BACKFILL_TABLES.map(({ table }) => table);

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

describe('workspace_id NOT NULL flip preparation (row 21)', () => {
  test('contract columns carry DEFAULT NULL, audit/outbox stay default-free', () => {
    const byTable = workspaceIdColumns();
    const withDefault = [...byTable.entries()]
      .filter(([, column]) => column.hasDefault)
      .map(([table]) => table)
      .sort();
    // Post-registry contract columns carry the same DEFAULT NULL:
    // idempotency_keys (literal NOT NULL, writer always supplies it)
    // and db_export_schedules (self-stamped + not-null CHECK in its
    // creating migration).
    expect(withDefault).toEqual(
      [...contractNames, ...parentNames, 'db_export_schedules', 'idempotency_keys'].sort(),
    );
    // Still nullable in the schema: the flip waits for the host report.
    for (const table of contractNames) {
      expect(byTable.get(table)?.notNull, table).toBe(false);
    }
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
    expect(defaulted).toEqual(contractNames);
    const notNullAlters = [
      ...migration.matchAll(/ALTER TABLE "\w+" ALTER COLUMN "workspace_id" SET NOT NULL;/g),
    ];
    expect(notNullAlters).toEqual([]);
    expect(migrationGateFailures(migration)).toEqual([]);
  });

  test('prepared flip asserts zero nulls, then sets NOT NULL, then drops CHECKs', () => {
    expect(hasContractMarker(WORKSPACE_NOT_NULL_SQL)).toBe(true);
    expect(migrationGateFailures(WORKSPACE_NOT_NULL_SQL)).toEqual([]);
    const asserted = [
      ...WORKSPACE_NOT_NULL_SQL.matchAll(
        /RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in (\w+)'/g,
      ),
    ]
      .map((match) => match[1]!)
      .sort();
    expect(asserted).toEqual(contractNames);
    const flipped = [
      ...WORKSPACE_NOT_NULL_SQL.matchAll(
        /ALTER TABLE "(\w+)" ALTER COLUMN "workspace_id" SET NOT NULL;/g,
      ),
    ]
      .map((match) => match[1]!)
      .sort();
    expect(flipped).toEqual(contractNames);
    const dropped = [
      ...WORKSPACE_NOT_NULL_SQL.matchAll(
        /ALTER TABLE "(\w+)" DROP CONSTRAINT IF EXISTS "\1_workspace_id_not_null";/g,
      ),
    ]
      .map((match) => match[1]!)
      .sort();
    expect(dropped).toEqual(contractNames);
    // Every assertion runs before the first ALTER, and each CHECK
    // drops only after its table's SET NOT NULL: no invariant gap,
    // and a replay (asserts pass, SET NOT NULL idempotent, DROP IF
    // EXISTS) converges.
    const lastAssert = WORKSPACE_NOT_NULL_SQL.lastIndexOf('RAISE EXCEPTION');
    const firstAlter = WORKSPACE_NOT_NULL_SQL.indexOf('ALTER TABLE');
    expect(lastAssert).toBeGreaterThan(-1);
    expect(firstAlter).toBeGreaterThan(lastAssert);
    for (const table of contractNames) {
      const setAt = WORKSPACE_NOT_NULL_SQL.indexOf(
        `ALTER TABLE "${table}" ALTER COLUMN "workspace_id" SET NOT NULL;`,
      );
      const dropAt = WORKSPACE_NOT_NULL_SQL.indexOf(
        `ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS`,
      );
      expect(dropAt, table).toBeGreaterThan(setAt);
    }
  });
});
