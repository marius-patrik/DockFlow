import { describe, expect, test } from 'bun:test';
import { checkFile, targetZone, zoneOf } from '../../scripts/import-boundaries';

/** @dockflow/lib is the extracted shared core (PLAN row 38): it never
 * depends on client/server/db, and both apps may import it. */
describe('import boundaries: core zone', () => {
  test('packages/lib files are core, @dockflow/lib resolves to core', () => {
    expect(zoneOf('packages/lib/src/parse-yaml.ts')).toBe('core');
    expect(targetZone('packages/client/src/lib/parse-yaml.ts', '@dockflow/lib/parse-yaml')).toBe(
      'core',
    );
    expect(targetZone('packages/server/src/index.ts', '@dockflow/lib/plugin')).toBe('core');
  });

  test('core importing client, server, db or node is a violation', () => {
    const file = 'packages/lib/src/example.ts';
    expect(checkFile(file, "import { x } from '@dockflow/client/lib/settings';")).toHaveLength(1);
    expect(checkFile(file, "import type { AppRouter } from '@dockflow/server/trpc';")).toHaveLength(
      1,
    );
    expect(checkFile(file, "import { readFileSync } from 'node:fs';")).toHaveLength(1);
  });

  test('client and server importing core is clean', () => {
    expect(
      checkFile(
        'packages/client/src/lib/parse-yaml.ts',
        "export { parseYaml } from '@dockflow/lib/parse-yaml';",
      ),
    ).toEqual([]);
    expect(
      checkFile(
        'packages/server/src/index.ts',
        "import { definePlugin } from '@dockflow/lib/plugin';",
      ),
    ).toEqual([]);
  });
});
