import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { commitCountFromVersion } from '../../../packages/client/src/lib/help/commit-count-from-version';
import { checkVersionManifests } from '../../scripts/check-version-manifests';
import { manifestVersions } from '../../scripts/manifest-versions';
import { releaseVersionFromCommitCount } from '../../scripts/release-version-from-commit-count';
import { stampVersionManifests } from '../../scripts/stamp-version-manifests';
import { lockWorkspaceVersions, versionManifests } from '../../scripts/version-manifests';
import { WORKSPACES } from '../../scripts/workspace-registry';

const repoRoot = path.resolve(import.meta.dir, '../../..');

/** Semver ordering, the comparison the Tauri updater performs. */
function compareSemver(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return (left[i] as number) - (right[i] as number);
  }
  return 0;
}

function write(root: string, relative: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  writeFileSync(path.join(root, relative), text);
}

describe('one version scheme across every manifest', () => {
  test('committed manifests all carry the same stamped version', () => {
    const versions = manifestVersions(repoRoot);
    expect(Object.keys(versions).sort()).toEqual(
      [
        'apps/cli/Cargo.toml',
        'apps/native/Cargo.toml',
        'apps/native/tauri.conf.json',
        'apps/tui/Cargo.toml',
        'package.json',
        ...WORKSPACES.map((dir) => `${dir}/package.json`),
      ].sort(),
    );
    const stamped = new Set(Object.values(versions));
    expect(stamped.size).toBe(1);
    const [version] = [...stamped] as [string];
    // Parts sum to a real commit count, and bun.lock records the same
    // workspace versions so frozen installs stay green.
    expect(commitCountFromVersion(version)).toBeGreaterThan(0);
    const lockVersions = lockWorkspaceVersions(
      readFileSync(path.join(repoRoot, 'bun.lock'), 'utf8'),
    );
    // Every workspace (packages/* + plugins/*) at the stamped version.
    expect(lockVersions.map((entry) => entry.workspace).sort()).toEqual([...WORKSPACES].sort());
    expect(lockVersions.map((entry) => entry.version)).toEqual(
      Array.from({ length: WORKSPACES.length }, () => version),
    );
  });

  test('stamp discovers new packages/plugins/apps and rewrites every manifest + bun.lock', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-version-'));
    write(
      root,
      'package.json',
      '{\n  "name": "dockflow",\n  "version": "0.1.9",\n  "workspaces": ["packages/newpkg", "plugins/newplugin"]\n}\n',
    );
    write(root, 'packages/newpkg/package.json', '{"name":"@dockflow/newpkg","version":"0.0.1"}\n');
    write(
      root,
      'plugins/newplugin/package.json',
      '{"name":"@dockflow/plugin-newplugin","version":"0.0.2"}\n',
    );
    write(
      root,
      'apps/newapp/Cargo.toml',
      '[package]\nname = "dockflow-newapp"\nversion = "0.1.0"\n\n[dependencies]\nclap = { version = "4" }\n',
    );
    write(root, 'apps/native/tauri.conf.json', '{\n  "version": "0.1.9"\n}\n');
    write(
      root,
      'bun.lock',
      '{\n  "workspaces": {\n    "packages/newpkg": {\n      "name": "@dockflow/newpkg",\n      "version": "0.0.1",\n    },\n    "plugins/newplugin": {\n      "name": "@dockflow/plugin-newplugin",\n      "version": "0.0.2",\n    },\n  },\n}\n',
    );

    expect(versionManifests(root).map((manifest) => manifest.path)).toEqual([
      'package.json',
      'packages/newpkg/package.json',
      'plugins/newplugin/package.json',
      'apps/newapp/Cargo.toml',
      'apps/native/tauri.conf.json',
    ]);
    const stamped = stampVersionManifests(root, '3.6340.4');
    expect(stamped).toContain('bun.lock');
    expect(new Set(Object.values(manifestVersions(root)))).toEqual(new Set(['3.6340.4']));
    // Dependency versions are not the package version and stay put.
    const cargoLines = readFileSync(path.join(root, 'apps/newapp/Cargo.toml'), 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    expect(cargoLines.slice(cargoLines.indexOf('[dependencies]') + 1)).toEqual([
      'clap = { version = "4" }',
    ]);
    const lock = JSON.parse(
      readFileSync(path.join(root, 'bun.lock'), 'utf8').replace(/,\s*([}\]])/g, '$1'),
    ) as { workspaces: Record<string, { version: string }> };
    expect(lock.workspaces['packages/newpkg']?.version).toBe('3.6340.4');
    expect(lock.workspaces['plugins/newplugin']?.version).toBe('3.6340.4');
  });

  test('stamp refuses a manifest without a version field, writing nothing', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-version-'));
    write(
      root,
      'package.json',
      '{"name":"dockflow","version":"0.1.9","workspaces":["packages/broken"]}\n',
    );
    write(root, 'packages/broken/package.json', '{"name":"@dockflow/broken"}\n');
    expect(() => stampVersionManifests(root, '0.1.10')).toThrow(
      'no version field to stamp in packages/broken/package.json',
    );
    const unstamped = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
      version: string;
    };
    expect(unstamped.version).toBe('0.1.9');
    expect(() => stampVersionManifests(root, 'v10')).toThrow('must be semver');
  });

  test('release version is the same scheme and updater-ordered', () => {
    expect(releaseVersionFromCommitCount(7915, '0.1.6241')).toEqual({
      commitCount: 7915,
      version: '0.1.7915',
      tag: 'v0.1.7915',
    });
    // Successive commits, then minor and major increments, each
    // outrank the previous under semver comparison — and every one
    // outranks the last pre-unification release bundle (0.0.4121),
    // so installed clients are offered the update.
    const sequence = [
      releaseVersionFromCommitCount(6116, '0.1.6115').version,
      releaseVersionFromCommitCount(6117, '0.1.6115').version,
      releaseVersionFromCommitCount(6118, '0.2.0').version,
      releaseVersionFromCommitCount(6119, '1.2.0').version,
    ];
    // Patch is the commit count itself (canonical 0.1.<build>), so
    // each successive count lands verbatim in the version.
    expect(sequence).toEqual(['0.1.6116', '0.1.6117', '0.2.6118', '1.2.6119']);
    for (let i = 1; i < sequence.length; i++) {
      expect(compareSemver(sequence[i] as string, sequence[i - 1] as string)).toBeGreaterThan(0);
    }
    expect(compareSemver(sequence[0] as string, '0.0.4121')).toBeGreaterThan(0);
    for (const version of sequence) {
      expect(commitCountFromVersion(version)).toBeGreaterThan(6115);
    }
  });
  test('gate passes the committed tree and names every drifted manifest', () => {
    const committed = checkVersionManifests(repoRoot);
    expect(committed.problems).toEqual([]);
    expect(committed.version).toBe(manifestVersions(repoRoot)['package.json'] ?? null);

    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-version-'));
    write(
      root,
      'package.json',
      '{"name":"dockflow","version":"0.1.6115","workspaces":["packages/client"]}\n',
    );
    write(
      root,
      'packages/client/package.json',
      '{"name":"@dockflow/client","version":"0.1.6115"}\n',
    );
    write(root, 'apps/native/Cargo.toml', '[package]\nname = "dockflow"\nversion = "0.0.4121"\n');
    write(
      root,
      'bun.lock',
      '{\n  "workspaces": {\n    "packages/client": {\n      "name": "@dockflow/client",\n      "version": "0.1.6114",\n    },\n  },\n}\n',
    );
    const drifted = checkVersionManifests(root);
    expect(drifted.version).toBeNull();
    expect(drifted.problems).toEqual([
      'apps/native/Cargo.toml carries 0.0.4121, root package.json carries 0.1.6115',
      'bun.lock workspace packages/client version 0.1.6114 != 0.1.6115',
    ]);
    // Stamping the same tree makes the gate pass at the new version.
    stampVersionManifests(root, '0.1.6116');
    expect(checkVersionManifests(root)).toMatchObject({ version: '0.1.6116', problems: [] });
  });

  test('gate rejects a uniformly legacy 0.0.<count> tree and junk versions', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-version-'));
    write(root, 'package.json', '{"name":"dockflow","version":"0.0.4121"}\n');
    write(root, 'apps/cli/Cargo.toml', '[package]\nname = "dockflow-cli"\nversion = "0.0.4121"\n');
    const legacy = checkVersionManifests(root);
    expect(legacy.version).toBeNull();
    expect(legacy.problems).toHaveLength(1);
    expect(legacy.problems[0]).toContain('pre-unification 0.0.<count>');

    write(root, 'package.json', '{"name":"dockflow","version":"v4121"}\n');
    write(root, 'apps/cli/Cargo.toml', '[package]\nname = "dockflow-cli"\nversion = "v4121"\n');
    expect(checkVersionManifests(root).problems[0]).toContain('is not semver');
  });

  test('stamp discovers apps package.json, packages Cargo.toml and any Tauri config', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-version-'));
    write(
      root,
      'package.json',
      '{"name":"dockflow","version":"0.1.9","workspaces":["packages/engine"]}\n',
    );
    write(root, 'apps/web/package.json', '{"name":"@dockflow/web","version":"0.0.1"}\n');
    write(root, 'packages/engine/Cargo.toml', '[package]\nname = "engine"\nversion = "0.0.2"\n');
    write(root, 'apps/desktop/tauri.conf.json', '{"version":"0.0.3"}\n');
    expect(versionManifests(root).map((manifest) => manifest.path)).toEqual([
      'package.json',
      'apps/web/package.json',
      'packages/engine/Cargo.toml',
      'apps/desktop/tauri.conf.json',
    ]);
    stampVersionManifests(root, '1.2.6113');
    expect(new Set(Object.values(manifestVersions(root)))).toEqual(new Set(['1.2.6113']));
    expect(checkVersionManifests(root).problems).toEqual([]);
  });

  test('gate catches planted plugin manifest and bun.lock disagreement', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-version-'));
    const lockWith = (pluginVersion: string) =>
      '{\n  "workspaces": {\n' +
      '    "packages/client": {\n      "name": "@dockflow/client",\n      "version": "0.1.6115",\n    },\n' +
      `    "plugins/image": {\n      "name": "@dockflow/plugin-image",\n      "version": "${pluginVersion}",\n    },\n` +
      '  },\n}\n';
    write(
      root,
      'package.json',
      '{"name":"dockflow","version":"0.1.6115","workspaces":["packages/client","plugins/image"]}\n',
    );
    write(
      root,
      'packages/client/package.json',
      '{"name":"@dockflow/client","version":"0.1.6115"}\n',
    );
    write(
      root,
      'plugins/image/package.json',
      '{"name":"@dockflow/plugin-image","version":"0.1.6115"}\n',
    );
    write(root, 'bun.lock', lockWith('0.1.6115'));
    expect(checkVersionManifests(root)).toMatchObject({ version: '0.1.6115', problems: [] });

    // Planted drift in the plugin manifest alone: named, gate fails.
    write(
      root,
      'plugins/image/package.json',
      '{"name":"@dockflow/plugin-image","version":"0.1.6114"}\n',
    );
    const manifestDrift = checkVersionManifests(root);
    expect(manifestDrift.version).toBeNull();
    expect(manifestDrift.problems).toEqual([
      'plugins/image/package.json carries 0.1.6114, root package.json carries 0.1.6115',
    ]);

    // Planted drift in the plugin's bun.lock entry alone: named too.
    write(
      root,
      'plugins/image/package.json',
      '{"name":"@dockflow/plugin-image","version":"0.1.6115"}\n',
    );
    write(root, 'bun.lock', lockWith('0.1.6114'));
    expect(checkVersionManifests(root).problems).toEqual([
      'bun.lock workspace plugins/image version 0.1.6114 != 0.1.6115',
    ]);

    // A plugin workspace bun.lock does not record yet: the gate names
    // the count gap and stamping refuses before writing anything.
    write(
      root,
      'bun.lock',
      '{\n  "workspaces": {\n    "packages/client": {\n      "name": "@dockflow/client",\n      "version": "0.1.6115",\n    },\n  },\n}\n',
    );
    expect(checkVersionManifests(root).problems).toEqual([
      'bun.lock records 1 workspace versions for 2 workspace manifests (root package.json workspaces)',
    ]);
    expect(() => stampVersionManifests(root, '0.1.6116')).toThrow(
      'bun.lock records 1 workspace versions for 2 workspace manifests',
    );
    expect(manifestVersions(root)['package.json']).toBe('0.1.6115');

    // With the lock complete again, one stamp covers plugin + lock.
    write(root, 'bun.lock', lockWith('0.1.6114'));
    stampVersionManifests(root, '0.1.6116');
    expect(checkVersionManifests(root)).toMatchObject({ version: '0.1.6116', problems: [] });
    expect(manifestVersions(root)['plugins/image/package.json']).toBe('0.1.6116');
  });
});

describe('version manifest workspace derivation', () => {
  test('workspace membership comes from root workspaces, any parent directory', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-version-'));
    write(
      root,
      'package.json',
      '{"name":"dockflow","version":"0.1.9","workspaces":["libs/tool"]}\n',
    );
    write(root, 'libs/tool/package.json', '{"name":"@dockflow/tool","version":"0.0.1"}\n');
    write(
      root,
      'bun.lock',
      '{\n  "workspaces": {\n    "libs/tool": {\n      "name": "@dockflow/tool",\n      "version": "0.0.1",\n    },\n  },\n}\n',
    );
    expect(versionManifests(root).map((manifest) => manifest.path)).toEqual([
      'package.json',
      'libs/tool/package.json',
    ]);
    stampVersionManifests(root, '0.1.6116');
    expect(checkVersionManifests(root)).toMatchObject({ version: '0.1.6116', problems: [] });
    expect(lockWorkspaceVersions(readFileSync(path.join(root, 'bun.lock'), 'utf8'))).toEqual([
      { workspace: 'libs/tool', version: '0.1.6116' },
    ]);
  });
});
