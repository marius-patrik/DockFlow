import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns, getTableName, is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import * as authSchema from '../../../packages/server/src/db/auth-schema';
import { migratorUrl } from '../../../packages/server/src/db/migrator-url';
import * as schema from '../../../packages/server/src/db/schema';
import {
  UPDATED_AT_TABLES,
  updatedAtTriggerSql,
} from '../../../packages/server/src/db/updated-at-trigger-sql';
import { migratorLockSql } from '../../scripts/migrator-lock-sql';

/**
 * database.md §13/§5/§21: auth instants are timestamptz, the migrator
 * session runs in UTC as `dockflow-migrator` under an advisory lock,
 * and every `updated_at` table carries the DB trigger that stamps
 * writers which leave the column unchanged.
 */
describe('auth timestamptz (database.md §13)', () => {
  test('every Better Auth timestamp column is timestamptz', () => {
    const columns = Object.values(authSchema)
      .filter((value) => is(value, PgTable))
      .flatMap((table) =>
        Object.values(getTableColumns(table))
          .filter((column) => column.columnType === 'PgTimestamp')
          .map((column) => ({
            table: getTableName(table),
            name: column.name,
            withTimezone: (column as { withTimezone?: boolean }).withTimezone,
          })),
      );
    expect(columns.length).toBe(14);
    for (const column of columns) {
      expect(column.withTimezone, `${column.table}.${column.name}`).toBe(true);
    }
  });
});

describe('migrator session (database.md §13/§21)', () => {
  test('migrator URL sets UTC and application_name, migrator role first', () => {
    const url = new URL(
      migratorUrl({
        MIGRATION_DATABASE_URL: 'postgres://migrator@db:5432/dockflow',
        DATABASE_URL: 'postgres://app@db:5432/dockflow',
      }),
    );
    expect(url.username).toBe('migrator');
    // Same session contract as the packaged migrator (§5).
    expect(url.searchParams.get('options')).toBe(
      '-c TimeZone=UTC -c application_name=dockflow-migrator ' +
        '-c lock_timeout=5000 -c row_security=off ' +
        '-c search_path=app,auth,system,public,pg_temp',
    );
  });

  test('existing options are preserved and the lock SQL is symmetric', () => {
    const url = new URL(
      migratorUrl({ DATABASE_URL: 'postgres://app@db/dockflow?options=-c%20search_path%3Dapp' }),
    );
    expect(url.searchParams.get('options')).toContain('search_path=app');
    expect(url.searchParams.get('options')).toContain('TimeZone=UTC');
    const { lock, unlock } = migratorLockSql();
    expect(lock).toBe("select pg_advisory_lock(hashtext('dockflow-migrator'))");
    expect(unlock).toBe("select pg_advisory_unlock(hashtext('dockflow-migrator'))");
  });
});

describe('updated_at trigger (database.md §13)', () => {
  test('registry matches every schema table carrying updated_at', () => {
    const tables = [...Object.values(schema), ...Object.values(authSchema)]
      .filter((value) => is(value, PgTable))
      .filter((table) =>
        Object.values(getTableColumns(table)).some((column) => column.name === 'updated_at'),
      )
      .map((table) => getTableName(table));
    expect([...new Set(tables)].sort()).toEqual([...UPDATED_AT_TABLES].sort());
  });

  test('trigger SQL stamps only unchanged updated_at, per registry table', () => {
    const sql = updatedAtTriggerSql();
    expect(sql).toContain('NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at');
    expect(sql).toContain('NEW.updated_at = now()');
    for (const table of UPDATED_AT_TABLES) {
      expect(sql).toContain(`CREATE TRIGGER ${table}_set_updated_at BEFORE UPDATE ON "${table}"`);
    }
  });

  test('checked-in migrations carry the trigger SQL', () => {
    const migrationsDir = path.join(import.meta.dir, '../../../packages/server/src/db/migrations');
    const triggerMigration = readFileSync(
      path.join(migrationsDir, '0011_auth_timestamptz_updated_at_trigger.sql'),
      'utf8',
    );
    // Parsed statements: every auth timestamp column converted to
    // timestamptz, and the trigger function created exactly once.
    const statements = triggerMigration
      .split('--> statement-breakpoint')
      .map((chunk) => chunk.trim())
      .filter(Boolean);
    const conversions = statements.flatMap((statement) => {
      const match = statement.match(
        /^ALTER TABLE "(\w+)" ALTER COLUMN "(\w+)" SET DATA TYPE (.+);$/,
      );
      return match ? [{ table: match[1], column: match[2], type: match[3] }] : [];
    });
    expect(conversions).toHaveLength(14);
    expect(new Set(conversions.map((entry) => entry.type))).toEqual(
      new Set(['timestamp with time zone']),
    );
    const functions = statements.flatMap((statement) => {
      const match = statement.match(/^CREATE OR REPLACE FUNCTION (\w+)\(\)/);
      return match ? [match[1]] : [];
    });
    expect(functions).toEqual(['dockflow_set_updated_at']);
    // Every registry table gets exactly one trigger across the
    // checked-in migrations: 0011 for the tables that existed then,
    // the creating migration for each table added since.
    // user_settings is the one rebuild (0068 per-key rows drops and
    // recreates the table), so its trigger is created twice; 0067
    // likewise re-created the 0052 sharing triggers.
    const allMigrations = readdirSync(migrationsDir)
      .filter((file) => file.endsWith('.sql'))
      .map((file) => readFileSync(path.join(migrationsDir, file), 'utf8'))
      .join('\n');
    for (const table of UPDATED_AT_TABLES) {
      const creations = allMigrations.match(
        new RegExp(`CREATE TRIGGER ${table}_set_updated_at`, 'g'),
      );
      const recreated = [
        'user_settings',
        'conversation_participants',
        'node_shares',
        'share_links',
      ];
      expect(creations?.length, table).toBe(recreated.includes(table) ? 2 : 1);
    }
  });
});
