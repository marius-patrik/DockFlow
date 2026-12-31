import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns } from 'drizzle-orm';
import { assertRecordVersionCurrent } from '../../../packages/server/src/assert-record-version-current';
import { nodes } from '../../../packages/server/src/db/nodes-schema';
import { layouts } from '../../../packages/server/src/db/tables/layouts';
import { userSettings } from '../../../packages/server/src/db/tables/user-settings';
import { tsStructure } from '../../scripts/ts-structure';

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
const databaseMd = read('.agents/requirements/database.md');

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
    const statements = migration
      .split('--> statement-breakpoint')
      .map((statement) =>
        statement
          .split('\n')
          .filter((line) => !line.trim().startsWith('--'))
          .join('\n')
          .trim()
          .replace(/;$/, ''),
      )
      .filter((statement) => statement.length > 0);
    expect(statements).toEqual([
      'ALTER TABLE "user_settings" ADD COLUMN "version" integer DEFAULT 1 NOT NULL',
      'ALTER TABLE "layouts" ADD COLUMN "version" integer DEFAULT 1 NOT NULL',
      'ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_version_positive" CHECK ("user_settings"."version" >= 1) NOT VALID',
      'ALTER TABLE "user_settings" VALIDATE CONSTRAINT "user_settings_version_positive"',
      'ALTER TABLE "layouts" ADD CONSTRAINT "layouts_version_positive" CHECK ("layouts"."version" >= 1) NOT VALID',
      'ALTER TABLE "layouts" VALIDATE CONSTRAINT "layouts_version_positive"',
    ]);
  });
  test('writers increment atomically and gate on baseVersion', () => {
    // Per-key/named-row writers (§1, migration 0068): the settings
    // diff write gates on the sentinel aggregate inside the account
    // lock, the layouts router gates on the named row's version
    // inside its lock, and backup restore bumps both.
    const writeSettings = tsStructure(
      read('packages/server/src/settings-rows/write-user-settings.ts'),
    );
    const layoutsRouter = tsStructure(read('packages/server/src/layouts-router.ts'));
    const upsertLayout = tsStructure(read('packages/server/src/upsert-named-layout.ts'));
    expect(writeSettings.memberChains).toContain('userSettings.version');
    // Stale base returns conflict-as-data (no 409), gated on both
    // baseUpdatedAt and baseVersion inside the account lock.
    expect(writeSettings.callArgs).toContain('settingsWriteConflict(current, options)');
    expect(writeSettings.memberChains).toContain('options.baseVersion');
    expect(writeSettings.memberChains).toContain('current?.version');
    expect(layoutsRouter.memberChains).toContain('layouts.version');
    expect(layoutsRouter.memberChains).toContain('input.baseVersion');
    expect(layoutsRouter.memberChains).toContain('row.version');
    expect(upsertLayout.memberChains).toContain('layouts.version');
  });
  test('§10 box is ticked with the evidence', () => {
    const line = databaseMd
      .split('\n')
      .find((candidate) => candidate.startsWith('- [x] `version int` column incremented'));
    expect(line).toBeDefined();
    expect(line?.includes('migration `0049`')).toBe(true);
  });
});
