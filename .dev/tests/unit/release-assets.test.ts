import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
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
import { releaseVersionFromCommitCount } from '../../scripts/release-version-from-commit-count';

describe('release version = commit count', () => {
  test('tag and bundle forms, monotonic, never resets', () => {
    // One scheme: semver parts sum to the commit count, base carries
    // the chosen major/minor (0.1.x here), tag names the count.
    expect(releaseVersionFromCommitCount(2348, '0.1.0')).toEqual({
      commitCount: 2348,
      version: '0.1.2347',
      tag: 'v2348',
    });
    expect(releaseVersionFromCommitCount(10000, '0.1.0').commitCount).toBeGreaterThan(9999);
  });

  test('rejects non-positive, fractional and MSI-overflowing counts', () => {
    expect(() => releaseVersionFromCommitCount(0, '0.1.0')).toThrow();
    expect(() => releaseVersionFromCommitCount(1.5, '0.1.0')).toThrow();
    expect(() => releaseVersionFromCommitCount(65537, '0.1.0')).toThrow();
  });

  test('parses only v<count> tags', () => {
    expect(parseReleaseTag('v2348')).toBe(2348);
    expect(parseReleaseTag('v0.1.0')).toBeNull();
    expect(parseReleaseTag('release-1')).toBeNull();
  });
});

describe('release checksums and notes', () => {
  test('checksum line format verifies with sha256sum -c', () => {
    expect(formatChecksumLine('abc123', 'dockflow-server-v1-linux-x64.tar.gz')).toBe(
      'abc123  dockflow-server-v1-linux-x64.tar.gz',
    );
  });

  test('notes carry changes, assets, run/install, signing honesty', () => {
    const notes = buildReleaseNotes({
      tag: 'v2348',
      previousTag: 'v2300',
      subjects: ['Add thing', 'Fix other'],
      assets: [
        { name: 'dockflow-server-v2348-linux-x64.tar.gz', bytes: 123_000_000 },
        { name: 'SHA256SUMS', bytes: 200 },
      ],
    });
    expect(notes).toContain('Changes since v2300');
    expect(notes).toContain('- Add thing');
    expect(notes).toContain('dockflow-server-v2348-linux-x64.tar.gz');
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
  test('closure follows required deps, copies installed optional platform pkgs only', () => {
    const modules = mkdtempSync(path.join(tmpdir(), 'dockflow-modules-'));
    const pkg = (name: string, manifest: object) => {
      mkdirSync(path.join(modules, name), { recursive: true });
      writeFileSync(path.join(modules, name, 'package.json'), JSON.stringify(manifest));
    };
    pkg('sharp', {
      dependencies: { '@img/colour': '1', semver: '7' },
      optionalDependencies: { '@img/sharp-linux-x64': '1', '@img/sharp-darwin-arm64': '1' },
    });
    pkg('@img/colour', {});
    pkg('@img/sharp-linux-x64', {});
    pkg('semver', {});
    const closure = collectSidecarClosure(modules, ['sharp', 'absent-required']);
    expect(closure.packages).toEqual(['@img/colour', '@img/sharp-linux-x64', 'semver', 'sharp']);
    expect(closure.missingRequired).toEqual(['absent-required']);
  });
});

describe('client asset names', () => {
  test('maps every Tauri bundle kind, skips the rest', () => {
    const prefix = 'dockflow-client-v2348-windows-x64';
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
      'dist',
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
