import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { serveWebClient } from '../../../packages/server/src/serve-web-client';
import {
  APPLE_SIGNING_SECRETS,
  appleSigningStatus,
  clientMatrix,
} from '../../scripts/apple-signing';
import { assertArchiveComplete } from '../../scripts/assert-archive-complete';
import { assertFullHistory } from '../../scripts/assert-full-history';
import { buildReleaseNotes } from '../../scripts/build-release-notes';
import { bundleVersion, clientAssetName } from '../../scripts/collect-client-assets';
import { collectSidecarClosure } from '../../scripts/collect-sidecar-closure';
import { explicitReleaseVersion } from '../../scripts/explicit-release-version';
import { formatBytes } from '../../scripts/format-bytes';
import { formatChecksumLine } from '../../scripts/format-checksum-line';
import { missingArchivePaths } from '../../scripts/missing-archive-paths';
import {
  ARCHIVE_FILES,
  REQUIRED_ARCHIVE_PATHS,
  SIDECAR_PACKAGES,
} from '../../scripts/package-server';
import { isReleaseTagForVersion, parseReleaseTag } from '../../scripts/parse-release-tag';
import { releaseVersionFromCommitCount } from '../../scripts/release-version-from-commit-count';
import { assessCodesignDetails } from '../../scripts/verify-macos-bundle';

describe('release version = commit count', () => {
  test('tag and bundle forms, monotonic, never resets', () => {
    // One canonical version: build 7915 is 0.1.7915 exactly and the
    // GitHub tag matches it, v0.1.7915-dev on the dev channel.
    expect(releaseVersionFromCommitCount(7915, '0.1.6241', 'dev')).toEqual({
      commitCount: 7915,
      version: '0.1.7915',
      tag: 'v0.1.7915-dev',
    });
    expect(releaseVersionFromCommitCount(7915, '0.1.6241').tag).toBe('v0.1.7915');
    expect(releaseVersionFromCommitCount(10000, '0.1.0').commitCount).toBeGreaterThan(9999);
  });

  test('explicit stamp version is consumed as-is, validated, no count read', () => {
    expect(explicitReleaseVersion('0.1.7915', '0.1.6241', 'dev')).toEqual({
      commitCount: 7915,
      version: '0.1.7915',
      tag: 'v0.1.7915-dev',
    });
    expect(() => explicitReleaseVersion('0.1.0', '0.1.6241')).toThrow('no build number');
    expect(() => explicitReleaseVersion('0.2.7915', '0.1.6241')).toThrow('major/minor');
    expect(() => explicitReleaseVersion('7915', '0.1.6241')).toThrow('--stamp-version must be');
    expect(() => explicitReleaseVersion('', '0.1.6241')).toThrow('--stamp-version must be');
  });

  test('count-derived stamping refuses a shallow checkout', () => {
    expect(() => assertFullHistory(true)).toThrow('shallow checkout');
    expect(() => assertFullHistory(false)).not.toThrow();
  });

  test('installer bundle filenames carry the canonical version', () => {
    expect(bundleVersion('Dockflow_0.1.7915_x64-setup.exe')).toBe('0.1.7915');
    expect(bundleVersion('Dockflow_0.1.0_x64-setup.exe')).toBe('0.1.0');
    expect(bundleVersion('dockflow_0.1.7915_amd64.deb')).toBe('0.1.7915');
    expect(bundleVersion('Dockflow-0.1.7915-1.x86_64.rpm')).toBe('0.1.7915');
    expect(bundleVersion('Dockflow.app.tar.gz')).toBeNull();
  });

  test('rejects non-positive, fractional and MSI-overflowing counts', () => {
    expect(() => releaseVersionFromCommitCount(0, '0.1.0')).toThrow();
    expect(() => releaseVersionFromCommitCount(1.5, '0.1.0')).toThrow();
    expect(() => releaseVersionFromCommitCount(65536, '0.1.0')).toThrow();
  });

  test('parses only v<version>[-dev] tags, bare v<build> is not a release tag', () => {
    expect(parseReleaseTag('v0.1.7915')).toBe(7915);
    expect(parseReleaseTag('v0.1.7915-dev')).toBe(7915);
    expect(parseReleaseTag('v7915-dev')).toBeNull();
    expect(parseReleaseTag('v7915')).toBeNull();
    expect(parseReleaseTag('release-1')).toBeNull();
    expect(isReleaseTagForVersion('v0.1.7915-dev', '0.1.7915')).toBe(true);
    expect(isReleaseTagForVersion('v7915-dev', '0.1.7915')).toBe(false);
    expect(isReleaseTagForVersion('v0.1.7914-dev', '0.1.7915')).toBe(false);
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
      tag: 'v0.1.2348',
      previousTag: 'v0.1.2300',
      subjects: ['Add thing', 'Fix other'],
      assets: [
        { name: 'dockflow-server-v0.1.2348-linux-x64.tar.gz', bytes: 123_000_000 },
        { name: 'SHA256SUMS', bytes: 200 },
      ],
    });
    expect(notes).toContain('Changes since v0.1.2300');
    expect(notes).toContain('- Add thing');
    expect(notes).toContain('dockflow-server-v0.1.2348-linux-x64.tar.gz');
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
    const prefix = 'dockflow-client-v0.1.2348-windows-x64';
    expect(clientAssetName('Dockflow_0.1.2348_x64-setup.exe', prefix)).toBe(`${prefix}-setup.exe`);
    expect(clientAssetName('Dockflow_0.1.2348_x64_en-US.msi', prefix)).toBe(`${prefix}.msi`);
    expect(clientAssetName('Dockflow.app.tar.gz', prefix)).toBe(`${prefix}.app.tar.gz`);
    expect(clientAssetName('dockflow_0.1.2348_amd64.AppImage', prefix)).toBe(`${prefix}.AppImage`);
    expect(clientAssetName('dockflow_0.1.2348_amd64.deb', prefix)).toBe(`${prefix}.deb`);
    expect(clientAssetName('Dockflow-0.1.2348-1.x86_64.rpm', prefix)).toBe(`${prefix}.rpm`);
    expect(clientAssetName('Dockflow_0.1.2348_aarch64.dmg', prefix)).toBe(`${prefix}.dmg`);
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

describe('macOS signing gate (issue #1944)', () => {
  const full = Object.fromEntries(APPLE_SIGNING_SECRETS.map((name) => [name, 'set']));

  test('no secrets = absent (withhold macOS), partial = named missing, full = configured', () => {
    expect(appleSigningStatus({})).toEqual({
      configured: false,
      absent: true,
      missing: [...APPLE_SIGNING_SECRETS],
    });
    const partial = appleSigningStatus(Object.fromEntries([['APPLE_CERTIFICATE', 'x']]));
    expect(partial.configured).toBe(false);
    expect(partial.absent).toBe(false);
    expect(partial.missing).toEqual(
      APPLE_SIGNING_SECRETS.filter((name) => name !== 'APPLE_CERTIFICATE'),
    );
    expect(appleSigningStatus(full)).toEqual({ configured: true, absent: false, missing: [] });
    // Empty string is absent, never a signing identity.
    expect(
      appleSigningStatus({ ...full, ...Object.fromEntries([['APPLE_ID', '']]) }).configured,
    ).toBe(false);
  });

  test('client matrix carries macOS only when signing is configured', () => {
    const unsigned = clientMatrix(false).map((entry) => entry.label);
    expect(unsigned).toEqual(['windows-x64', 'windows-arm64', 'linux-x64', 'linux-arm64']);
    const signed = clientMatrix(true);
    expect(signed.map((entry) => entry.label)).toEqual(['macos-arm64', 'macos-x64', ...unsigned]);
    expect(signed[0]).toMatchObject({ target: 'aarch64-apple-darwin', bundles: 'dmg,app' });
  });

  test('the shipped v7952-dev ad-hoc bundle is refused, a Developer ID bundle passes', () => {
    // Real `codesign -dvvv` output from the v7952-dev DMG that
    // Gatekeeper called damaged (issue #1944).
    const adhoc = [
      'Identifier=dockflow',
      'Format=app bundle with Mach-O thin (arm64)',
      'CodeDirectory v=20400 size=211144 flags=0x20002(adhoc,linker-signed) hashes=6595+0 location=embedded',
      'Signature=adhoc',
      'Info.plist=not bound',
      'TeamIdentifier=not set',
      'Sealed Resources=none',
    ].join('\n');
    const problems = assessCodesignDetails(adhoc, 'ABCDE12345');
    expect(problems).toContain('signature is ad-hoc');
    expect(problems).toContain('no Developer ID Application authority');
    expect(problems).toContain('hardened runtime flag missing');
    expect(problems).toContain('resources are not sealed');
    expect(problems.length).toBe(6);

    const signed = [
      'Identifier=com.patrik.dockflow',
      'CodeDirectory v=20500 size=1000 flags=0x10000(runtime) hashes=100+7 location=embedded',
      'Authority=Developer ID Application: Patrik Marius (ABCDE12345)',
      'Authority=Developer ID Certification Authority',
      'TeamIdentifier=ABCDE12345',
      'Sealed Resources version=2 rules=13 files=42',
    ].join('\n');
    expect(assessCodesignDetails(signed, 'ABCDE12345')).toEqual([]);
    expect(assessCodesignDetails(signed, 'ZZZZZ99999')).toEqual([
      'TeamIdentifier is not ZZZZZ99999',
    ]);
  });

  test('release notes withhold macOS honestly and claim signing only with the asset', () => {
    const base = { tag: 'v7952-dev', previousTag: null, subjects: [] };
    const withheld = buildReleaseNotes({
      ...base,
      assets: [{ name: 'dockflow-client-v7952-dev-windows-x64-setup.exe', bytes: 1 }],
    });
    expect(withheld).toContain('No macOS client asset is published');
    expect(withheld).toContain('APPLE_CERTIFICATE');
    expect(withheld).toContain('- macOS: no client asset in this release');
    const signed = buildReleaseNotes({
      ...base,
      assets: [{ name: 'dockflow-client-v7952-dev-macos-arm64.dmg', bytes: 1 }],
    });
    expect(signed).toContain('Developer ID signed, notarised and stapled');
    expect(signed).toContain('drag Dockflow to Applications');
  });
});
