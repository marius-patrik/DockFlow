import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { dbPushRefusal } from '../../scripts/db-push';

// TODO row 121 (#337): db:push is local-dev only; production uses
// reviewed generate+migrate. The guard must refuse before drizzle-kit
// runs, and package.json must route db:push through it.
describe('db:push production guard (row 121)', () => {
  test('refuses NODE_ENV=production and DOCKFLOW_ENV=production', () => {
    expect(dbPushRefusal({ NODE_ENV: 'production' })).toContain('db:push refused');
    expect(dbPushRefusal({ DOCKFLOW_ENV: 'production' })).toContain('db:migrate');
  });

  test('allows dev/test/unset envs', () => {
    expect(dbPushRefusal({})).toBeNull();
    expect(dbPushRefusal({ NODE_ENV: 'development' })).toBeNull();
    expect(dbPushRefusal({ NODE_ENV: 'test', DOCKFLOW_ENV: 'staging' })).toBeNull();
  });

  test('package.json routes db:push through the guard', () => {
    const pkg = JSON.parse(
      readFileSync(path.join(import.meta.dir, '../../../package.json'), 'utf8'),
    ) as { scripts: Record<string, string> };
    expect(pkg.scripts['db:push']).toBe('bun run .dev/scripts/db-push.ts');
    expect(pkg.scripts['db:migrate']).toBe('bun run .dev/scripts/db-migrate.ts');
  });
});
