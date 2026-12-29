import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Runtime drop-in plugins (Cordis plan D2): folder presence
// in .data/plugins/ is availability, discovery reads manifest.json
// only, and every shipped manifest is valid against the contract in
// .data/plugins/manifest.schema.json. Positive parse/validation
// outcomes, no source-text pins (.agents/AGENTS.md, gates rule).

const root = path.resolve(import.meta.dir, '../../..');
const pluginsDir = path.join(root, '.data/plugins');

interface Manifest {
  id?: unknown;
  title?: unknown;
  version?: unknown;
  entry?: unknown;
  inject?: unknown;
  permissions?: unknown;
}

const CAPABILITY = /^(db:.+|fs:.+|net|shell|secrets|host)$/;

function validateManifest(manifest: Manifest, folder: string): string[] {
  const errors: string[] = [];
  if (manifest.id !== folder) errors.push(`id must equal folder name (${folder})`);
  if (typeof manifest.title !== 'string' || !manifest.title.trim())
    errors.push('title must be a non-empty string');
  if (typeof manifest.version !== 'string' || !/^\d+\.\d+\.\d+/.test(manifest.version))
    errors.push('version must be semver');
  if (typeof manifest.entry !== 'string' || !manifest.entry) {
    errors.push('entry must be a relative path inside the plugin folder');
  } else {
    const resolved = path.resolve(pluginsDir, folder, manifest.entry);
    if (!resolved.startsWith(path.join(pluginsDir, folder) + path.sep))
      errors.push('entry must stay inside the plugin folder');
    else if (!existsSync(resolved)) errors.push(`entry file missing: ${manifest.entry}`);
  }
  for (const field of ['inject', 'permissions'] as const) {
    const value = manifest[field];
    if (value === undefined) continue;
    if (!Array.isArray(value) || value.some((item) => typeof item !== 'string'))
      errors.push(`${field} must be an array of strings`);
  }
  if (Array.isArray(manifest.permissions))
    for (const permission of manifest.permissions)
      if (typeof permission === 'string' && !CAPABILITY.test(permission))
        errors.push(`unknown permission: ${permission}`);
  return errors;
}

function shippedManifests(): { folder: string; manifest: Manifest }[] {
  return readdirSync(pluginsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((folder) => existsSync(path.join(pluginsDir, folder, 'manifest.json')))
    .sort()
    .map((folder) => ({
      folder,
      manifest: JSON.parse(
        readFileSync(path.join(pluginsDir, folder, 'manifest.json'), 'utf8'),
      ) as Manifest,
    }));
}

describe('.data drop-in plugins', () => {
  test('every shipped manifest validates and ids are unique', () => {
    const shipped = shippedManifests();
    const results = shipped.map(({ folder, manifest }) => ({
      folder,
      errors: validateManifest(manifest, folder),
    }));
    expect(results).toEqual(shipped.map(({ folder }) => ({ folder, errors: [] })));
    const ids = shipped.map(({ manifest }) => manifest.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('example-hello');
  });

  test('manifest schema requires the discovery fields', () => {
    const schema = JSON.parse(
      readFileSync(path.join(pluginsDir, 'manifest.schema.json'), 'utf8'),
    ) as { required: string[]; additionalProperties: boolean };
    expect([...schema.required].sort()).toEqual(['entry', 'id', 'title', 'version']);
    expect(schema.additionalProperties).toBe(false);
  });

  test('validation rejects an escaping entry and unknown permission', () => {
    const errors = validateManifest(
      {
        id: 'example-hello',
        title: 'Example Hello',
        version: '0.1.0',
        entry: '../outside.ts',
        permissions: ['root'],
      },
      'example-hello',
    );
    expect(errors).toEqual([
      'entry must stay inside the plugin folder',
      'unknown permission: root',
    ]);
  });

  test('example entry default-exports the plugin lifecycle shape', async () => {
    const entry = path.join(pluginsDir, 'example-hello/index.ts');
    const mod = (await import(pathToFileURL(entry).href)) as {
      default: { name: string; apply: () => unknown };
    };
    expect(mod.default.name).toBe('example-hello');
    const dispose = mod.default.apply();
    expect(typeof dispose).toBe('function');
    (dispose as () => void)();
  });
});
