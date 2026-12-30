import { describe, expect, test } from 'bun:test';
import { checkFile } from '../../scripts/check-file';
import { targetZone } from '../../scripts/target-zone';
import { zoneOf } from '../../scripts/zone-of';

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

/** plugins/<name> (@dockflow/plugin-<name>, first: diagram) never
 * imports client/server/db/lib or another plugin; apps may import
 * plugin functions (multipackage plan dependency direction). */
describe('import boundaries: plugin zone', () => {
  const file = 'plugins/diagram/functions/diagram/example.ts';

  test('plugin files are plugin zone, plugin specifiers resolve to it', () => {
    expect(zoneOf(file)).toBe('plugin');
    expect(
      targetZone(
        'plugins/diagram/components/FlowPanel/part-01.tsx',
        '@dockflow/plugin-diagram/functions/diagram-model',
      ),
    ).toBe('plugin');
  });

  test('plugin importing client, lib, node or another plugin is a violation', () => {
    expect(checkFile(file, "import { x } from '@/lib/settings';")).toHaveLength(1);
    expect(checkFile(file, "import { x } from '@dockflow/client/lib/settings';")).toHaveLength(1);
    expect(checkFile(file, "import { readFileSync } from 'node:fs';")).toHaveLength(1);
    expect(
      checkFile(file, "import { x } from '@dockflow/plugin-terminal/functions/example';"),
    ).toHaveLength(1);
    expect(
      checkFile(file, "import { x } from '../../../terminal/functions/example';"),
    ).toHaveLength(1);
  });

  test('plugin importing itself and client importing plugin functions is clean', () => {
    expect(checkFile(file, "import { x } from './types';")).toEqual([]);
    expect(
      checkFile(file, "import { x } from '@dockflow/plugin-diagram/functions/diagram/types';"),
    ).toEqual([]);
    expect(
      checkFile(
        'plugins/diagram/components/FlowPanel/part-01.tsx',
        "import { generateMermaid } from '@dockflow/plugin-diagram/functions/diagram-model';",
      ),
    ).toEqual([]);
  });
});
