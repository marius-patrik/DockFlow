import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns } from 'drizzle-orm';
import { nodes } from '../../../packages/client/src/db/nodes-schema';
import { layouts } from '../../../packages/client/src/db/tables/layouts';
import { userSettings } from '../../../packages/client/src/db/tables/user-settings';
import { assertRecordVersionCurrent } from '../../../packages/server/src/assert-record-version-current';

/**
 * database.md §10 last box: `version int` optimistic-concurrency
 * counter on editable current-state rows (settings/layouts/metadata),
 * incremented per update, stale base conflicts (migration 0049).
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');
const migration = read(
  'packages/server/src/db/migrations/0049_record-version-settings-layouts.sql',
);
const databaseMd = read('.agents/notes/requirements/database.md');

describe('assertRecordVersionCurrent (§10)', () => {
  test('matching base and omitted base are accepted', () => {
    expect(() => assertRecordVersionCurrent(3, 3)).not.toThrow();
    expect(() => assertRecordVersionCurrent(undefined, 3)).not.toThrow();
    expect(() => assertRecordVersionCurrent(undefined, undefined)).not.toThrow();
  });
  test('stale, future and deleted-row bases conflict', () => {
    for (const [base, current] of [
      [2, 3],
      [4, 3],
      [1, undefined],
      [1, null],
    ] as const) {
      let code = '';
      try {
        assertRecordVersionCurrent(base, current);
      } catch (error) {
        code = (error as { code?: string }).code ?? '';
      }
      expect(code).toBe('CONFLICT');
    }
  });
});

describe('version column on settings/layouts/metadata (§10)', () => {
  test('all three editable rows carry a not-null version starting at 1', () => {
    for (const table of [userSettings, layouts, nodes]) {
      const version = getTableColumns(table).version;
      expect(version.notNull).toBe(true);
      expect(version.default).toBe(1);
    }
  });
  test('migration 0049 adds the column + positive check to both tables', () => {
    expect(migration).toContain(
      'ALTER TABLE "user_settings" ADD COLUMN "version" integer DEFAULT 1 NOT NULL',
    );
    expect(migration).toContain(
      'ALTER TABLE "layouts" ADD COLUMN "version" integer DEFAULT 1 NOT NULL',
    );
    expect(migration).toContain('user_settings_version_positive');
    expect(migration).toContain('layouts_version_positive');
  });
  test('writers increment atomically and gate on baseVersion', () => {
    const settings = read('packages/server/src/settings.ts');
    const trpc = read('packages/server/src/trpc.ts');
    const backup = read('packages/server/src/backup.ts');
    expect(settings).toContain('version: sql`${userSettings.version} + 1`');
    expect(settings).toContain('setWhere: eq(userSettings.version, input.baseVersion)');
    expect(trpc).toContain('version: sql`${layouts.version} + 1`');
    expect(trpc).toContain('setWhere: eq(layouts.version, input.baseVersion)');
    expect(backup).toContain('version: sql`${userSettings.version} + 1`');
    expect(backup).toContain('version: sql`${layouts.version} + 1`');
  });
  test('§10 box is ticked with the evidence', () => {
    expect(databaseMd).toContain('- [x] `version int` column incremented on update');
    expect(databaseMd).toContain('migration `0049_record-version-settings-layouts`');
  });
});
