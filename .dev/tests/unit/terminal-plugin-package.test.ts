import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsePluginManifest } from '@dockflow/lib/plugin';
import { generatedClientPlugins } from '../../../packages/client/src/lib/plugins.generated.client';
import { generatedServerPlugins } from '../../../packages/server/src/plugins.generated.server';
import { getTerminalHost } from '../../../plugins/terminal/components/terminal-host/get-terminal-host';
import { registerTerminalHost } from '../../../plugins/terminal/components/terminal-host/register-terminal-host';

// Row 65 (issue #319): terminal is a plugin package with a manifest
// the scanner accepts, entries that load as plugins, a generated-
// index entry on both sides, and a host registry whose unregistered
// defaults are the signed-out shell. Core composition with the
// plugin absent is covered by plugin-index.test.ts (zero-plugin
// index); panel-registry projection is the named remainder.

const root = join(import.meta.dir, '..', '..', '..');

describe('terminal plugin package', () => {
  test('manifest parses and its entries exist', () => {
    const raw = JSON.parse(
      readFileSync(join(root, 'plugins', 'terminal', 'manifest.json'), 'utf8'),
    ) as unknown;
    const { manifest, error } = parsePluginManifest(raw, 'in-tree');
    expect(error).toBeNull();
    expect(manifest?.id).toBe('terminal');
    expect(manifest?.permissions).toEqual(['shell']);
    expect(manifest?.clientEntry).toBe('components/plugin-entry.ts');
    expect(manifest?.serverEntry).toBe('functions/plugin-entry.ts');
    for (const entry of [manifest?.clientEntry, manifest?.serverEntry]) {
      expect(entry).not.toBeNull();
      expect(existsSync(join(root, 'plugins', 'terminal', entry ?? ''))).toBe(true);
    }
  });

  test('client/server entries load as named plugins', async () => {
    const client = (await import(
      join(root, 'plugins', 'terminal', 'components', 'plugin-entry.ts')
    )) as { default: { name: string; apply: unknown } };
    const server = (await import(
      join(root, 'plugins', 'terminal', 'functions', 'plugin-entry.ts')
    )) as { default: { name: string; apply: unknown } };
    expect(client.default.name).toBe('terminal');
    expect(typeof client.default.apply).toBe('function');
    expect(server.default.name).toBe('terminal');
    expect(typeof server.default.apply).toBe('function');
  });

  test('terminal is in the generated client and server indexes', () => {
    expect(generatedClientPlugins.map((entry) => entry.id)).toContain('terminal');
    expect(generatedServerPlugins.map((entry) => entry.id)).toContain('terminal');
  });

  test('host registry defaults signed-out and merges registration', () => {
    expect(getTerminalHost().useSession()).toEqual({ data: null, isPending: false });
    expect(getTerminalHost().translate('terminal')).toBe('terminal');
    registerTerminalHost({ translate: (key) => `t:${key}` });
    expect(getTerminalHost().translate('terminal')).toBe('t:terminal');
    // Unregistered members keep their defaults after a partial merge.
    expect(getTerminalHost().useSession().data).toBeNull();
  });
});
