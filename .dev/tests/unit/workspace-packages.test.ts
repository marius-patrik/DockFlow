import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Multipackage mechanics (issue #319): Bun isolated linker adopted,
// workspace packages private with publishable-clean exports, Cordis
// exact-pinned behind the lib facade (issue #570).

const root = join(import.meta.dirname, '..', '..', '..');

interface PackageJson {
  name: string;
  private?: boolean;
  license?: string;
  type?: string;
  files?: string[];
  workspaces?: string[];
  exports?: Record<string, string | Record<string, string>>;
  dependencies?: Record<string, string>;
}

const readPackage = (dir: string): PackageJson =>
  JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8')) as PackageJson;

describe('workspace packages', () => {
  const rootPackage = readPackage('.');
  const workspaceDirs = rootPackage.workspaces ?? [];

  test('root declares the workspace packages and isolated linker', () => {
    expect(workspaceDirs).toEqual([
      'packages/client',
      'packages/core',
      'packages/framework',
      'packages/lib',
      'packages/sdk',
      'packages/server',
      'plugins/diagram',
      'plugins/layout',
      'plugins/document',
      'plugins/sheet',
      'plugins/image',
      'plugins/vector',
      'plugins/code',
      'plugins/terminal',
      'plugins/appearance',
      'plugins/git',
      'plugins/forge',
      'plugins/pcb',
      'plugins/keychain',
      'plugins/3d',
      'plugins/preferences',
      'plugins/cad',
      'plugins/browser',
      'plugins/slide',
      'plugins/remote',
      'plugins/explorer',
      'plugins/agent',
      'plugins/database',
      'plugins/music',
    ]);
    // Parsed TOML: section -> key -> value.
    const bunfig: Record<string, Record<string, string>> = {};
    let section = '';
    for (const line of readFileSync(join(root, 'bunfig.toml'), 'utf8').split('\n')) {
      const header = line.trim().match(/^\[(.+)\]$/);
      if (header) {
        section = header[1] ?? '';
        bunfig[section] ??= {};
        continue;
      }
      const entry = line.trim().match(/^(\w+) = "([^"]*)"$/);
      const target = bunfig[section];
      if (entry && target) target[entry[1] ?? ''] = entry[2] ?? '';
    }
    expect(bunfig).toEqual({ install: { linker: 'isolated' } });
  });

  test('the Dockerfile copies every workspace manifest before install', () => {
    // The image install layer is a pruned checkout: bun refuses to
    // install when a workspace a remaining workspace depends on is
    // missing, so each new workspace needs its manifest COPY line.
    const copyLines = readFileSync(join(root, 'Dockerfile'), 'utf8')
      .split('\n')
      .filter((line) => line.startsWith('COPY '));
    for (const dir of workspaceDirs) {
      expect(copyLines).toContain(`COPY ${dir}/package.json ${dir}/package.json`);
    }
  });

  test('every workspace package is private with clean exports', () => {
    for (const dir of workspaceDirs) {
      const pkg = readPackage(dir);
      expect(pkg.private).toBe(true);
      expect(pkg.license).toBe('AGPL-3.0-only');
      expect(pkg.type).toBe('module');
      expect(pkg.files?.length).toBeGreaterThan(0);
      const exportsMap = pkg.exports ?? {};
      expect(exportsMap['./package.json']).toBe('./package.json');
      for (const [subpath, target] of Object.entries(exportsMap)) {
        // No mega-wildcard exposing the whole source tree.
        expect(subpath).not.toBe('./*');
        if (subpath === './package.json') continue;
        const conditions = target as Record<string, string>;
        expect(conditions.types).toBe(conditions.default);
        // Pattern targets resolve to a real source directory;
        // concrete targets resolve to a real file.
        const resolved = (conditions.default ?? '').replace(/\*.*$/, '');
        expect(existsSync(join(root, dir, resolved))).toBe(true);
      }
    }
  });

  test('cordis is exact-pinned in lib and only lib depends on it', () => {
    const lib = readPackage('packages/lib');
    expect(lib.dependencies?.cordis).toMatch(/^\d+\.\d+\.\d+-rc\.\d+$/);
    const cordisOwners = workspaceDirs.filter(
      (dir) => readPackage(dir).dependencies?.cordis !== undefined,
    );
    expect(cordisOwners).toEqual(['packages/lib']);
  });
});
