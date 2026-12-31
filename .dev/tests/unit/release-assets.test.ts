import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { serveWebClient } from '../../../packages/server/src/serve-web-client';
import { assertArchiveComplete } from '../../scripts/assert-archive-complete';
import { buildReleaseNotes } from '../../scripts/build-release-notes';
import { clientAssetName } from '../../scripts/collect-client-assets';
import { collectSidecarClosure } from '../../scripts/collect-sidecar-closure';
import { formatBytes } from '../../scripts/format-bytes';
import { formatChecksumLine } from '../../scripts/format-checksum-line';
import { missingArchivePaths } from '../../scripts/missing-archive-paths';
import {
  ARCHIVE_FILES,
  REQUIRED_ARCHIVE_PATHS,
  SIDECAR_PACKAGES,
} from '../../scripts/package-server';
import { parseReleaseTag } from '../../scripts/parse-release-tag';
import {
  expectedReleaseAssets,
  githubMatrix,
  RELEASE_ASSET_MATRIX,
  releaseAssetProblems,
} from '../../scripts/release-asset-matrix';
import { releaseVersionFromCommitCount } from '../../scripts/release-version-from-commit-count';

describe('release version = commit count', () => {
  test('tag and bundle forms, monotonic, never resets', () => {
    // Canonical 0.1.<build> everywhere (#1900): tag, title, assets,
    // installer, manifests and in-client display are one string.
    expect(releaseVersionFromCommitCount(7915, '0.1.6241')).toEqual({
      commitCount: 7915,
      version: '0.1.7915',
      tag: 'v0.1.7915',
    });
    expect(releaseVersionFromCommitCount(7915, '0.1.6241', 'dev').tag).toBe('v0.1.7915-dev');
    expect(releaseVersionFromCommitCount(10000, '0.1.0').commitCount).toBeGreaterThan(9999);
  });

  test('rejects non-positive, fractional and MSI-overflowing counts', () => {
    expect(() => releaseVersionFromCommitCount(0, '0.1.0')).toThrow();
    expect(() => releaseVersionFromCommitCount(1.5, '0.1.0')).toThrow();
    expect(() => releaseVersionFromCommitCount(65537, '0.1.0')).toThrow();
  });

  test('parses only canonical v0.1.<build> tags; bare build is a defect', () => {
    expect(parseReleaseTag('v0.1.7915')).toBe(7915);
    expect(parseReleaseTag('v0.1.7915-dev')).toBe(7915);
    expect(parseReleaseTag('v7915')).toBeNull();
    expect(parseReleaseTag('v7915-dev')).toBeNull();
    expect(parseReleaseTag('release-1')).toBeNull();
  });

  test('asset matrix: three classes, mobile brainless, gate catches planted mismatch', () => {
    const classes = new Set(RELEASE_ASSET_MATRIX.map((row) => row.class));
    expect([...classes].sort()).toEqual(['brainless', 'headless', 'integrated']);
    const labels = RELEASE_ASSET_MATRIX.map((row) => `${row.class}:${row.label}`);
    expect(labels).toContain('brainless:ios-arm64');
    expect(labels).toContain('brainless:android-arm64');
    // Mobile rows are exactly the brainless pair.
    expect(
      labels
        .filter((label) => label.endsWith(':ios-arm64') || label.endsWith(':android-arm64'))
        .sort(),
    ).toEqual(['brainless:android-arm64', 'brainless:ios-arm64']);
    // Pairing contract per class.
    for (const row of RELEASE_ASSET_MATRIX) {
      expect(row.pairing).toBe(
        row.class === 'headless'
          ? 'exposes'
          : row.class === 'integrated'
            ? 'local-automatic'
            : 'remote-configurable',
      );
    }
    const complete = expectedReleaseAssets('0.1.7915', 'dev');
    expect(complete).toContain('dockflow-headless-v0.1.7915-dev-linux-x64.tar.gz');
    expect(complete).toContain('dockflow-integrated-v0.1.7915-dev-windows-x64-setup.exe');
    expect(complete).toContain('dockflow-brainless-v0.1.7915-dev-ios-arm64-simulator.app.tar.gz');
    expect(complete).toContain('dockflow-brainless-v0.1.7915-dev-android-arm64.apk');
    expect(releaseAssetProblems(complete, '0.1.7915', 'dev')).toEqual([]);
    // Planted mismatches fail: bare build, legacy class, missing row.
    const planted = complete.map((name) =>
      name.replace(
        'dockflow-headless-v0.1.7915-dev-linux-x64.tar.gz',
        'dockflow-server-v7915-dev-linux-x64.tar.gz',
      ),
    );
    const problems = releaseAssetProblems(planted, '0.1.7915', 'dev');
    expect(problems.join('\n')).toContain(
      'missing asset dockflow-headless-v0.1.7915-dev-linux-x64.tar.gz',
    );
    expect(problems.join('\n')).toContain('bare-build version');
    expect(problems.join('\n')).toContain('legacy asset name');
    // Workflow matrices derive from the same definition.
    expect(githubMatrix('mobile').include).toHaveLength(3);
    expect(githubMatrix('headless').include).toHaveLength(6);
    expect(githubMatrix('desktop').include).toHaveLength(12);
  });
});

describe('release checksums and notes', () => {
  test('checksum line format verifies with sha256sum -c', () => {
    expect(formatChecksumLine('abc123', 'dockflow-headless-v0.1.1-linux-x64.tar.gz')).toBe(
      'abc123  dockflow-headless-v0.1.1-linux-x64.tar.gz',
    );
  });

  test('notes carry changes, assets, run/install, signing honesty', () => {
    const notes = buildReleaseNotes({
      tag: 'v0.1.7915',
      previousTag: 'v0.1.7900',
      subjects: ['Add thing', 'Fix other'],
      assets: [
        { name: 'dockflow-headless-v0.1.7915-linux-x64.tar.gz', bytes: 123_000_000 },
        { name: 'SHA256SUMS', bytes: 200 },
      ],
    });
    expect(notes).toContain('Changes since v0.1.7900');
    expect(notes).toContain('- Add thing');
    expect(notes).toContain('dockflow-headless-v0.1.7915-linux-x64.tar.gz');
    expect(notes).toContain('dockflow-integrated-*');
    expect(notes).toContain('dockflow-brainless-*');
    expect(notes).toContain('Exposes pairing for');
    expect(notes).toContain('Pairs with its bundled local server automatically.');
    expect(notes).toContain('Pairs with a remote server');
    expect(notes).toContain('unsigned');
    expect(notes).toContain('sha256sum -c SHA256SUMS');
  });

  test('formatBytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 kB');
    expect(formatBytes(123_000_000)).toBe('117.3 MB');
  });
});

describe('server sidecars', () => {
  test('closure resolves from the server workspace, copies installed optional platform pkgs only', () => {
    // Bun isolated workspace layout: the server workspace's
    // node_modules symlinks into the root .bun store, where a
    // package's deps are its siblings; root-only deps sit in the
    // root node_modules and resolve by walking up.
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-modules-'));
    const pkg = (dir: string, manifest: object) => {
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, 'package.json'), JSON.stringify(manifest));
    };
    const store = path.join(root, 'node_modules/.bun/sharp@1/node_modules');
    pkg(path.join(store, 'sharp'), {
      dependencies: { '@img/colour': '1', semver: '7' },
      optionalDependencies: { '@img/sharp-linux-x64': '1', '@img/sharp-darwin-arm64': '1' },
    });
    pkg(path.join(store, '@img/colour'), {});
    pkg(path.join(store, '@img/sharp-linux-x64'), {});
    pkg(path.join(root, 'node_modules/semver'), {});
    const serverDir = path.join(root, 'packages/server');
    mkdirSync(path.join(serverDir, 'node_modules'), { recursive: true });
    symlinkSync(path.join(store, 'sharp'), path.join(serverDir, 'node_modules/sharp'), 'junction');
    const closure = collectSidecarClosure(serverDir, ['sharp', 'absent-required']);
    expect(closure.packages).toEqual(['@img/colour', '@img/sharp-linux-x64', 'semver', 'sharp']);
    expect(closure.missingRequired).toEqual(['absent-required']);
    expect(closure.resolved.sharp).toBe(realpathSync(path.join(store, 'sharp')));
    expect(closure.resolved.semver).toBe(realpathSync(path.join(root, 'node_modules/semver')));
  });
});

describe('client asset names', () => {
  test('maps every Tauri bundle kind, skips the rest', () => {
    const prefix = 'dockflow-brainless-v0.1.7915-windows-x64';
    expect(clientAssetName('Dockflow_0.0.2348_x64-setup.exe', prefix)).toBe(`${prefix}-setup.exe`);
    expect(clientAssetName('Dockflow_0.0.2348_x64_en-US.msi', prefix)).toBe(`${prefix}.msi`);
    expect(clientAssetName('Dockflow.app.tar.gz', prefix)).toBe(`${prefix}.app.tar.gz`);
    expect(clientAssetName('dockflow_0.0.2348_amd64.AppImage', prefix)).toBe(`${prefix}.AppImage`);
    expect(clientAssetName('dockflow_0.0.2348_amd64.deb', prefix)).toBe(`${prefix}.deb`);
    expect(clientAssetName('Dockflow-0.0.2348-1.x86_64.rpm', prefix)).toBe(`${prefix}.rpm`);
    expect(clientAssetName('Dockflow_0.0.2348_aarch64.dmg', prefix)).toBe(`${prefix}.dmg`);
    expect(clientAssetName('Dockflow.app.tar.gz.sig', prefix)).toBe(`${prefix}.app.tar.gz.sig`);
  });
});

describe('serveWebClient', () => {
  function fixture(): string {
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-web-'));
    mkdirSync(path.join(root, 'dist', 'static'), { recursive: true });
    writeFileSync(path.join(root, 'dist', 'index.html'), '<html>dockflow</html>');
    writeFileSync(path.join(root, 'dist', 'static', 'app.js'), 'console.log(1)');
    writeFileSync(path.join(root, 'secret.txt'), 'secret');
    return root;
  }

  test('serves index, assets and SPA fallback; guards traversal and /api', async () => {
    const root = fixture();
    const index = serveWebClient(new Request('http://x/'), root);
    expect(await index?.text()).toContain('dockflow');
    const asset = serveWebClient(new Request('http://x/static/app.js'), root);
    expect(await asset?.text()).toContain('console.log');
    const spa = serveWebClient(new Request('http://x/some/route'), root);
    expect(await spa?.text()).toContain('dockflow');
    expect(serveWebClient(new Request('http://x/missing.js'), root)?.status).toBe(404);
    const traversal = serveWebClient(new Request('http://x/../secret.txt'), root);
    expect(traversal?.status).toBe(404);
    expect(serveWebClient(new Request('http://x/api/health'), root)).toBeNull();
    expect(serveWebClient(new Request('http://x/', { method: 'POST' }), root)).toBeNull();
  });

  test('absent dist = API-only (null)', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-web-'));
    expect(serveWebClient(new Request('http://x/'), root)).toBeNull();
  });
});

describe('server archive completeness (fail-closed)', () => {
  test('manifest carries licence, settings schema, resourcepacks and migrator inputs', () => {
    const destinations = ARCHIVE_FILES.map(([, to]) => to);
    expect(destinations).toEqual([
      'LICENSE',
      'settings.yaml',
      '.env.example',
      'README.md',
      'RELEASE.md',
      '.data/resourcepacks',
    ]);
    expect(SIDECAR_PACKAGES).toContain('pg');
    expect(REQUIRED_ARCHIVE_PATHS).toContain('db/migrate.ts');
    expect(REQUIRED_ARCHIVE_PATHS).toContain('db/migrations/meta/_journal.json');
  });

  test('a fully staged tree reports nothing missing and packages', () => {
    const staging = mkdtempSync(path.join(tmpdir(), 'dockflow-archive-'));
    for (const entry of REQUIRED_ARCHIVE_PATHS) {
      mkdirSync(path.join(staging, path.dirname(entry)), { recursive: true });
      writeFileSync(path.join(staging, entry), 'x');
    }
    expect(missingArchivePaths(staging)).toEqual([]);
    expect(() => assertArchiveComplete([])).not.toThrow();
  });

  test('missing runtime pieces are named and refuse packaging', () => {
    const staging = mkdtempSync(path.join(tmpdir(), 'dockflow-archive-'));
    const missing = missingArchivePaths(staging);
    expect(missing).toEqual([...REQUIRED_ARCHIVE_PATHS]);
    expect(() => assertArchiveComplete(missing)).toThrow('LICENSE');
    expect(() => assertArchiveComplete(['settings.yaml'])).toThrow(
      'incomplete archive, refusing to package; missing: settings.yaml',
    );
  });
});
