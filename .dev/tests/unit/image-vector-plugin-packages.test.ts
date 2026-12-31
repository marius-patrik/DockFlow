import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsePluginManifest } from '@dockflow/lib/plugin';
import { generatedClientPlugins } from '../../../packages/client/src/lib/plugins.generated.client';
import { generatedServerPlugins } from '../../../packages/server/src/plugins.generated.server';

// Rows 47+48 (issue #319): image and vector are plugin packages with
// manifests the scanner accepts, entries that load as plugins, and
// generated-index entries on both sides. Core composition with the
// plugins absent is covered by plugin-index.test.ts (zero-plugin
// index); panel-registry projection is the named remainder.

const root = join(import.meta.dir, '..', '..', '..');

const packages = [
  { folder: 'image', id: 'image', permission: 'db:image' },
  { folder: 'vector', id: 'vector', permission: 'db:illustrator' },
] as const;

describe('image/vector plugin packages', () => {
  for (const pkg of packages) {
    test(`${pkg.folder} manifest parses and its entries exist`, () => {
      const raw = JSON.parse(
        readFileSync(join(root, 'plugins', pkg.folder, 'manifest.json'), 'utf8'),
      ) as unknown;
      const { manifest, error } = parsePluginManifest(raw, 'in-tree');
      expect(error).toBeNull();
      expect(manifest?.id).toBe(pkg.id);
      expect(manifest?.permissions).toEqual([pkg.permission]);
      expect(manifest?.clientEntry).toBe('components/plugin-entry.ts');
      expect(manifest?.serverEntry).toBe('functions/plugin-entry.ts');
      for (const entry of [manifest?.clientEntry, manifest?.serverEntry]) {
        expect(entry).not.toBeNull();
        expect(existsSync(join(root, 'plugins', pkg.folder, entry ?? ''))).toBe(true);
      }
    });

    test(`${pkg.folder} client/server entries load as named plugins`, async () => {
      const client = (await import(
        join(root, 'plugins', pkg.folder, 'components', 'plugin-entry.ts')
      )) as { default: { name: string; apply: unknown } };
      const server = (await import(
        join(root, 'plugins', pkg.folder, 'functions', 'plugin-entry.ts')
      )) as { default: { name: string; apply: unknown } };
      expect(client.default.name).toBe(pkg.id);
      expect(typeof client.default.apply).toBe('function');
      expect(server.default.name).toBe(pkg.id);
      expect(typeof server.default.apply).toBe('function');
    });

    test(`${pkg.folder} is in the generated client and server indexes`, () => {
      expect(generatedClientPlugins.map((entry) => entry.id)).toContain(pkg.id);
      expect(generatedServerPlugins.map((entry) => entry.id)).toContain(pkg.id);
    });
  }
});
