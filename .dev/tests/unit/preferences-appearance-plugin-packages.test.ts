import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsePluginManifest } from '@dockflow/lib/plugin';
import { tsStructure } from '../../scripts/ts-structure';

// Preferences + Appearance plugin packages (rows 63+64, issue #319):
// manifests parse, client/server entries exist and load as named
// plugins, both ids present in the generated client/server indexes.
// Zero-plugin composition stays covered by plugin-index tests.

const root = join(import.meta.dirname, '..', '..', '..');

describe.each([
  { id: 'preferences', title: 'Preferences' },
  { id: 'appearance', title: 'Appearance' },
])('$id plugin package', ({ id, title }) => {
  test('manifest parses with client and server entries', () => {
    const raw: unknown = JSON.parse(
      readFileSync(join(root, 'plugins', id, 'manifest.json'), 'utf8'),
    );
    const parsed = parsePluginManifest(raw, 'in-tree');
    expect(parsed.error).toBeNull();
    expect(parsed.manifest?.id).toBe(id);
    expect(parsed.manifest?.title).toBe(title);
    expect(parsed.manifest?.clientEntry).toBe('components/plugin-entry.ts');
    expect(parsed.manifest?.serverEntry).toBe('functions/plugin-entry.ts');
    expect(existsSync(join(root, 'plugins', id, 'components/plugin-entry.ts'))).toBe(true);
    expect(existsSync(join(root, 'plugins', id, 'functions/plugin-entry.ts'))).toBe(true);
  });

  test('entries load as named plugins', async () => {
    const client = await import(`@dockflow/plugin-${id}/components/plugin-entry`);
    const server = await import(`@dockflow/plugin-${id}/functions/plugin-entry`);
    expect(client.default.name).toBe(id);
    expect(server.default.name).toBe(id);
    expect(typeof client.default.apply).toBe('function');
    expect(typeof server.default.apply).toBe('function');
  });

  test('id present in generated client and server indexes', () => {
    const clientIndex = tsStructure(
      readFileSync(join(root, 'packages/client/src/lib/plugins.generated.client.ts'), 'utf8'),
    );
    const serverIndex = tsStructure(
      readFileSync(join(root, 'packages/server/src/plugins.generated.server.ts'), 'utf8'),
    );
    // The generated indexes register the plugin by its exact id
    // property (a mention in a comment or path does not count).
    expect(clientIndex.stringProperties.id).toContain(id);
    expect(serverIndex.stringProperties.id).toContain(id);
  });
});
