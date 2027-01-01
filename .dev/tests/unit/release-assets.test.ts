import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { serveWebClient } from '../../../packages/server/src/serve-web-client';
import {
  APPLE_SIGNING_SECRETS,
  appleSigningStatus,
  clientMatrix,
} from '../../scripts/apple-signing';
import { assertArchiveComplete } from '../../scripts/assert-archive-complete';
import { buildReleaseNotes } from '../../scripts/build-release-notes';
import {
  clientAssetName,
  listBundleFiles,
  planClientAssets,
} from '../../scripts/collect-client-assets';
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
  pruneForeignPrebuilds,
  pruneProceduralLanguageExtensions,
} from '../../scripts/prune-foreign-prebuilds';
import {
  expectedReleaseAssets,
  githubMatrix,
  RELEASE_ASSET_MATRIX,
  releaseAssetProblems,
} from '../../scripts/release-asset-matrix';
import { releaseVersionFromCommitCount } from '../../scripts/release-version-from-commit-count';
import { assessCodesignDetails } from '../../scripts/verify-macos-bundle';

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
    // Integrated linux-arm64 AppImage withheld (linuxdeploy
    // patchelf breaks staged Bun arm64, run 53191437331);
    // brainless arm64 AppImage still ships.
    expect(
      complete.filter((name) => name.startsWith('dockflow-integrated-v0.1.7915-dev-linux-arm64')),
    ).toEqual([
      'dockflow-integrated-v0.1.7915-dev-linux-arm64.deb',
      'dockflow-integrated-v0.1.7915-dev-linux-arm64.rpm',
    ]);
    expect(complete).toContain('dockflow-brainless-v0.1.7915-dev-linux-arm64.AppImage');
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

  test('collection plan refuses stale-version and duplicate bundles by name', () => {
    // Run 53120815176: the restored target cache held a stale
    // 0.1.0 MSI beside the fresh 0.1.8328 one; the stamp was
    // correct and collection must refuse, never pick one silently.
    const prefix = 'dockflow-brainless-v0.1.8328-dev-windows-x64';
    expect(
      planClientAssets(
        [
          'bundle/nsis/Dockflow_0.1.8328_x64-setup.exe',
          'bundle/msi/Dockflow_0.1.8328_x64_en-US.msi',
        ],
        prefix,
        '0.1.8328',
      ).map((planned) => planned.assetName),
    ).toEqual([`${prefix}-setup.exe`, `${prefix}.msi`]);
    expect(() =>
      planClientAssets(
        ['bundle/msi/Dockflow_0.1.0_x64_en-US.msi', 'bundle/msi/Dockflow_0.1.8328_x64_en-US.msi'],
        prefix,
        '0.1.8328',
      ),
    ).toThrow('Dockflow_0.1.0_x64_en-US.msi carries version 0.1.0');
    expect(() =>
      planClientAssets(
        ['a/Dockflow_0.1.8328_x64_en-US.msi', 'b/Dockflow_0.1.8328_x64_en-US.msi'],
        prefix,
        '0.1.8328',
      ),
    ).toThrow(`both map to asset ${prefix}.msi`);
  });

  test('listing takes bundle outputs only, never linuxdeploy tooling or AppDir contents', () => {
    // Run 53162065632 (issue #1953): the recursive walk found
    // Tauri's downloaded linuxdeploy under appimage/tools/ and
    // refused collection for colliding with the real AppImage.
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-bundle-'));
    const put = (relative: string) => {
      mkdirSync(path.join(root, path.dirname(relative)), { recursive: true });
      writeFileSync(path.join(root, relative), 'x');
    };
    put('appimage/Dockflow_0.1.8496_amd64.AppImage');
    put('appimage/Dockflow_0.1.8496_amd64.AppImage.sig');
    put('appimage/tools/linuxdeploy-07333c6-x86_64.AppImage');
    put('appimage/tools/linuxdeploy-plugin-appimage-x86_64.AppImage');
    put('appimage/Dockflow.AppDir/usr/lib/Dockflow/server-bundle/bun.exe');
    put('deb/Dockflow_0.1.8496_amd64.deb');
    put('rpm/Dockflow-0.1.8496-1.x86_64.rpm');
    const prefix = 'dockflow-brainless-v0.1.8496-dev-linux-x64';
    expect(
      planClientAssets(listBundleFiles(root), prefix, '0.1.8496').map(
        (planned) => planned.assetName,
      ),
    ).toEqual([`${prefix}.AppImage`, `${prefix}.AppImage.sig`, `${prefix}.deb`, `${prefix}.rpm`]);
  });
});

describe('foreign prebuild pruning (issue #1953)', () => {
  test('keeps only the host platform/arch prebuilds, removes the rest by name', () => {
    // Run 53162065632: bare-url/prebuilds/android-ia32 in the
    // integrated AppDir failed linuxdeploy (`libm.so` not found).
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-staging-'));
    const variants = [
      'linux-x64',
      'linux-x64-glibc',
      'linux-arm64',
      'android-ia32',
      'android-arm64',
      'darwin-arm64',
      'win32-x64',
    ];
    for (const variant of variants) {
      const dir = path.join(root, 'node_modules/bare-url/prebuilds', variant);
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, 'bare-url.bare'), 'x');
    }
    // A scoped package's nested prebuilds prune the same way, and
    // non-prebuild trees are untouched.
    mkdirSync(path.join(root, 'node_modules/@scope/pkg/prebuilds/darwin-x64'), {
      recursive: true,
    });
    mkdirSync(path.join(root, 'node_modules/bare-url/lib'), { recursive: true });
    const removed = pruneForeignPrebuilds(root, 'linux', 'x64');
    expect(removed).toEqual([
      path.join('node_modules/@scope/pkg/prebuilds/darwin-x64'),
      path.join('node_modules/bare-url/prebuilds/android-arm64'),
      path.join('node_modules/bare-url/prebuilds/android-ia32'),
      path.join('node_modules/bare-url/prebuilds/darwin-arm64'),
      path.join('node_modules/bare-url/prebuilds/linux-arm64'),
      path.join('node_modules/bare-url/prebuilds/win32-x64'),
    ]);
    expect(
      existsSync(path.join(root, 'node_modules/bare-url/prebuilds/linux-x64/bare-url.bare')),
    ).toBe(true);
    expect(existsSync(path.join(root, 'node_modules/bare-url/prebuilds/linux-x64-glibc'))).toBe(
      true,
    );
    expect(existsSync(path.join(root, 'node_modules/bare-url/lib'))).toBe(true);
  });

  test('prunes embedded-Postgres procedural extensions, keeps plpgsql', () => {
    // Runs 53176754184/53182812296: plpython3.so links
    // libpython3.6m and hstore_plperl.so links libperl, neither
    // findable by linuxdeploy, failing integrated Linux.
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-staging-'));
    const lib = path.join(root, 'node_modules/@embedded-postgres/linux-x64/native/lib/postgresql');
    mkdirSync(lib, { recursive: true });
    const names = ['plpython3.so', 'ltree_plpython3.so', 'hstore_plperl.so', 'pltcl.so'];
    for (const name of [...names, 'plpgsql.so']) {
      writeFileSync(path.join(lib, name), 'x');
    }
    const removed = pruneProceduralLanguageExtensions(root);
    const base = 'node_modules/@embedded-postgres/linux-x64/native/lib/postgresql';
    expect(removed).toEqual([
      path.join(base, 'hstore_plperl.so'),
      path.join(base, 'ltree_plpython3.so'),
      path.join(base, 'plpython3.so'),
      path.join(base, 'pltcl.so'),
    ]);
    expect(existsSync(path.join(lib, 'plpgsql.so'))).toBe(true);
  });
});

describe('linuxdeploy patchelf wrapper (issue #1953)', () => {
  test('server-bundle ELF is left untouched, everything else delegates', () => {
    // Run 53191437331: linuxdeploy set rpath $ORIGIN on the arm64
    // server-bundle Bun binary, then its GTK plugin pass failed
    // deploying that binary's dependencies ("Failed to run ldd:
    // exited with code 1") and Publish was skipped. The wrapper
    // linuxdeploy calls via $PATCHELF must succeed without
    // touching server-bundle targets, and pass every other call
    // through to the real patchelf unchanged.
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-patchelf-'));
    const calls = path.join(root, 'calls.txt');
    const delegate = path.join(root, 'real-patchelf.sh');
    writeFileSync(delegate, `#!/bin/sh\nprintf '%s\\n' "$*" >> ${calls}\necho delegated\n`);
    chmodSync(delegate, 0o755);
    const wrapper = path.resolve(import.meta.dir, '../../scripts/linuxdeploy-patchelf.sh');
    const env = { ...process.env };
    env.REAL_PATCHELF = delegate;
    const run = (args: string[]) =>
      spawnSync('/bin/sh', [wrapper, ...args], { encoding: 'utf8', env });

    const appDir = '/build/Dockflow.AppDir/usr/lib/Dockflow';
    for (const args of [
      ['--print-rpath', `${appDir}/server-bundle/bun`],
      ['--set-rpath', '$ORIGIN', `${appDir}/server-bundle/bun`],
      [
        '--set-rpath',
        '$ORIGIN/../lib:$ORIGIN',
        `${appDir}/server-bundle/node_modules/@embedded-postgres/linux-arm64/native/bin/postgres`,
      ],
    ]) {
      const result = run(args);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe('');
    }
    expect(existsSync(calls)).toBe(false);

    const delegated = run([
      '--set-rpath',
      '$ORIGIN',
      '/build/Dockflow.AppDir/usr/lib/libgtk-3.so.0',
    ]);
    expect(delegated.status).toBe(0);
    expect(delegated.stdout).toBe('delegated\n');
    expect(readFileSync(calls, 'utf8')).toBe(
      '--set-rpath $ORIGIN /build/Dockflow.AppDir/usr/lib/libgtk-3.so.0\n',
    );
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
      assets: [{ name: 'dockflow-brainless-v0.1.7952-dev-windows-x64-setup.exe', bytes: 1 }],
    });
    expect(withheld).toContain('No macOS client asset is published');
    expect(withheld).toContain('APPLE_CERTIFICATE');
    expect(withheld).toContain('- macOS: no client asset in this release');
    const signed = buildReleaseNotes({
      ...base,
      assets: [{ name: 'dockflow-integrated-v0.1.7952-dev-macos-arm64.dmg', bytes: 1 }],
    });
    expect(signed).toContain('Developer ID signed, notarised and stapled');
    expect(signed).toContain('drag Dockflow to Applications');
  });
});
