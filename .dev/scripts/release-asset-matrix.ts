/**
 * Canonical release asset matrix (issue #1900). The ONE definition of
 * what a Dockflow release ships: asset classes, platforms, runners,
 * targets, bundles, pairing behaviour, signing and updater manifests.
 * The release workflow derives its job matrices from here
 * (`--github-matrix <job>`), asset naming derives from here, and
 * `.agents/requirements/release-assets.md` mirrors this table.
 * Hand-maintaining any of those in parallel is a second definition.
 *
 * Classes:
 * - headless: server only, no UI. Exposes pairing (remote-login
 *   challenge/verify + API) for brainless clients.
 * - integrated: server + client in one install (desktop). The native
 *   shell spawns the bundled server and pairs with it locally,
 *   automatically — no server entry to configure.
 * - brainless: client only, no embedded server/DB. Pairs with a
 *   remote headless/integrated server; the API base is configurable
 *   and persisted (remote-server registry).
 *
 * Version: `0.1.<build>` everywhere — GitHub tag `v0.1.<build>`
 * (dev: `v0.1.<build>-dev`), release title, asset names, package,
 * Tauri, installer, updater/host manifests and the in-client display
 * are the same string, derived once in release-version.ts. A bare
 * `<build>` anywhere is a defect.
 */

import { appleSigningStatus } from './apple-signing';

export type ReleaseClass = 'headless' | 'integrated' | 'brainless';

export interface ReleaseAssetRow {
  class: ReleaseClass;
  /** Asset label: <platform>-<arch>, e.g. windows-x64, ios-arm64. */
  label: string;
  runner: string;
  /** Rust target for Tauri rows; null for headless server rows. */
  target: string | null;
  /** Tauri bundle kinds, or archive kind for headless. */
  bundles: string;
  /** Asset file suffixes this row produces (before optional .sig). */
  suffixes: string[];
  pairing: 'exposes' | 'local-automatic' | 'remote-configurable';
  /** Updater manifest file for this class, or null (store/manual). */
  updaterManifest: string | null;
  signing: string;
}

interface DesktopRow extends Omit<ReleaseAssetRow, 'class' | 'pairing' | 'updaterManifest'> {
  /** Integrated-only bundle override when the integrated class
   *  cannot produce every brainless bundle on this platform. */
  integratedBundles?: string;
  integratedSuffixes?: string[];
  integratedSigning?: string;
}

const DESKTOP: DesktopRow[] = [
  {
    label: 'macos-arm64',
    runner: 'macos-15-intel', // cross-compile; arm64 runners queue-starve
    target: 'aarch64-apple-darwin',
    bundles: 'dmg,app',
    suffixes: ['.dmg', '.app.tar.gz'],
    signing: 'Developer ID + notarisation when APPLE_* secrets exist, else unsigned',
  },
  {
    label: 'macos-x64',
    runner: 'macos-15-intel',
    target: 'x86_64-apple-darwin',
    bundles: 'dmg,app',
    suffixes: ['.dmg', '.app.tar.gz'],
    signing: 'Developer ID + notarisation when APPLE_* secrets exist, else unsigned',
  },
  {
    label: 'windows-x64',
    runner: 'windows-2025',
    target: 'x86_64-pc-windows-msvc',
    bundles: 'nsis,msi',
    suffixes: ['-setup.exe', '.msi'],
    signing: 'Authenticode when WINDOWS_CERTIFICATE exists, else unsigned',
  },
  {
    label: 'windows-arm64',
    runner: 'windows-11-arm',
    target: 'aarch64-pc-windows-msvc',
    bundles: 'nsis,msi',
    suffixes: ['-setup.exe', '.msi'],
    signing: 'Authenticode when WINDOWS_CERTIFICATE exists, else unsigned',
  },
  {
    label: 'linux-x64',
    runner: 'ubuntu-24.04',
    target: 'x86_64-unknown-linux-gnu',
    bundles: 'deb,rpm,appimage',
    suffixes: ['.deb', '.rpm', '.AppImage'],
    signing: 'unsigned packages; AppImage updates via signed updater manifest',
  },
  {
    label: 'linux-arm64',
    runner: 'ubuntu-24.04-arm',
    target: 'aarch64-unknown-linux-gnu',
    bundles: 'deb,rpm,appimage',
    suffixes: ['.deb', '.rpm', '.AppImage'],
    signing: 'unsigned packages; AppImage updates via signed updater manifest',
    // Integrated linux-arm64 AppImage is withheld (named loss, run
    // 53191437331): linuxdeploy patchelf-sets rpath $ORIGIN on the
    // staged server-bundle Bun binary and its gtk plugin pass then
    // fails `ldd` on that binary (exit 1), aborting the bundle.
    // Brainless linux-arm64 AppImage (no server bundle) and
    // integrated linux-x64 AppImage both build. Integrated arm64
    // ships deb/rpm; restore AppImage when linuxdeploy can leave
    // prebuilt resource ELF alone.
    integratedBundles: 'deb,rpm',
    integratedSuffixes: ['.deb', '.rpm'],
    integratedSigning:
      'unsigned packages; AppImage withheld (linuxdeploy patchelf breaks staged Bun arm64, run 53191437331)',
  },
];

const HEADLESS: Array<Omit<ReleaseAssetRow, 'class' | 'pairing' | 'updaterManifest'>> = [
  {
    label: 'linux-x64',
    runner: 'ubuntu-24.04',
    target: null,
    bundles: 'tar.gz',
    suffixes: ['.tar.gz'],
    signing: 'unsigned; SHA256SUMS + provenance',
  },
  {
    label: 'linux-arm64',
    runner: 'ubuntu-24.04-arm',
    target: null,
    bundles: 'tar.gz',
    suffixes: ['.tar.gz'],
    signing: 'unsigned; SHA256SUMS + provenance',
  },
  {
    label: 'macos-arm64',
    runner: 'macos-26',
    target: null,
    bundles: 'tar.gz',
    suffixes: ['.tar.gz'],
    signing: 'unsigned; SHA256SUMS + provenance',
  },
  {
    label: 'macos-x64',
    runner: 'macos-15-intel',
    target: null,
    bundles: 'tar.gz',
    suffixes: ['.tar.gz'],
    signing: 'unsigned; SHA256SUMS + provenance',
  },
  {
    label: 'windows-x64',
    runner: 'windows-2025',
    target: null,
    bundles: 'zip',
    suffixes: ['.zip'],
    signing: 'unsigned; SHA256SUMS + provenance',
  },
  {
    label: 'windows-arm64',
    runner: 'windows-11-arm',
    target: null,
    bundles: 'zip',
    suffixes: ['.zip'],
    signing: 'unsigned; SHA256SUMS + provenance',
  },
];

/**
 * Mobile is brainless-only: iOS/Android cannot host the embedded
 * Postgres + Bun server, so no integrated/headless mobile row exists.
 * iOS ships an unsigned simulator .app until Apple signing secrets
 * exist (device/TestFlight needs a paid team + provisioning — named,
 * never claimed store-ready). Android ships a debug-signed APK +
 * unsigned AAB until a release keystore secret exists.
 */
const MOBILE: Array<Omit<ReleaseAssetRow, 'class' | 'pairing' | 'updaterManifest'>> = [
  {
    label: 'android-arm64',
    runner: 'ubuntu-24.04',
    target: 'aarch64-linux-android',
    bundles: 'apk,aab',
    suffixes: ['.apk', '.aab'],
    signing: 'debug-signed APK, unsigned AAB; release keystore secret pending',
  },
  {
    label: 'android-x64',
    runner: 'ubuntu-24.04',
    target: 'x86_64-linux-android',
    bundles: 'apk',
    suffixes: ['.apk'],
    signing: 'debug-signed APK (emulator); release keystore secret pending',
  },
  {
    label: 'ios-arm64',
    runner: 'macos-26',
    target: 'aarch64-apple-ios-sim',
    bundles: 'app',
    suffixes: ['-simulator.app.tar.gz'],
    signing: 'unsigned simulator build; device/TestFlight needs Apple team signing secrets',
  },
];

export const RELEASE_ASSET_MATRIX: ReleaseAssetRow[] = [
  ...HEADLESS.map((row) => ({
    ...row,
    class: 'headless' as const,
    pairing: 'exposes' as const,
    updaterManifest: 'host-manifest.json',
  })),
  ...DESKTOP.map(({ integratedBundles, integratedSuffixes, integratedSigning, ...row }) => ({
    ...row,
    bundles: integratedBundles ?? row.bundles,
    suffixes: integratedSuffixes ?? row.suffixes,
    signing: integratedSigning ?? row.signing,
    class: 'integrated' as const,
    pairing: 'local-automatic' as const,
    updaterManifest: 'latest-integrated.json',
  })),
  ...DESKTOP.map(({ integratedBundles, integratedSuffixes, integratedSigning, ...row }) => ({
    ...row,
    class: 'brainless' as const,
    pairing: 'remote-configurable' as const,
    updaterManifest: 'latest-brainless.json',
  })),
  ...MOBILE.map((row) => ({
    ...row,
    class: 'brainless' as const,
    pairing: 'remote-configurable' as const,
    updaterManifest: null,
  })),
];

/** Canonical asset name: class + version + platform/arch + suffix. */
export function releaseAssetName(
  row: Pick<ReleaseAssetRow, 'class' | 'label'>,
  version: string,
  suffix: string,
  channel: 'stable' | 'dev' = 'stable',
): string {
  const channelSuffix = channel === 'dev' ? '-dev' : '';
  return `dockflow-${row.class}-v${version}${channelSuffix}-${row.label}${suffix}`;
}

/** Every asset name a complete release must contain. */
export function expectedReleaseAssets(
  version: string,
  channel: 'stable' | 'dev' = 'stable',
  appleSigningConfigured = true,
): string[] {
  const names = RELEASE_ASSET_MATRIX.filter(
    (row) => appleSigningConfigured || row.class === 'headless' || !row.label.startsWith('macos'),
  ).flatMap((row) => row.suffixes.map((suffix) => releaseAssetName(row, version, suffix, channel)));
  return [...names, 'SHA256SUMS'].sort();
}

/**
 * Gate: a published asset list must cover the matrix at one version.
 * Bare-build names (`-v7915-`), wrong version, or a missing class row
 * are named problems. Signature files (.sig) and manifests are extra
 * and allowed; unknown dockflow-* assets are named.
 */
export function releaseAssetProblems(
  assetNames: string[],
  version: string,
  channel: 'stable' | 'dev' = 'stable',
  appleSigningConfigured = true,
): string[] {
  const problems: string[] = [];
  const expected = new Set(expectedReleaseAssets(version, channel, appleSigningConfigured));
  const present = new Set(assetNames);
  for (const name of expected) {
    if (!present.has(name)) problems.push(`missing asset ${name}`);
  }
  for (const name of assetNames) {
    if (/^dockflow-(client|server|web)-/.test(name)) {
      problems.push(`legacy asset name ${name}: class must be headless/integrated/brainless`);
    } else if (
      name.startsWith('dockflow-') &&
      !expected.has(name) &&
      !expected.has(name.replace(/\.sig$/, ''))
    ) {
      problems.push(`unexpected asset ${name} for version ${version} (${channel})`);
    }
    if (/-v[0-9]+(-dev)?-/.test(name)) {
      problems.push(`bare-build version in ${name}: must be v${version}`);
    }
  }
  return problems;
}

/** GitHub Actions matrix JSON for one workflow job, derived here. */
export function githubMatrix(
  job: 'headless' | 'desktop' | 'mobile',
  appleSigningConfigured = true,
): { include: object[] } {
  if (job === 'headless') {
    return {
      include: RELEASE_ASSET_MATRIX.filter((row) => row.class === 'headless').map((row) => ({
        label: row.label,
        runner: row.runner,
      })),
    };
  }
  if (job === 'mobile') {
    return {
      include: RELEASE_ASSET_MATRIX.filter(
        (row) => row.class === 'brainless' && row.target?.match(/android|ios/),
      ).map((row) => ({
        label: row.label,
        runner: row.runner,
        target: row.target,
        bundles: row.bundles,
      })),
    };
  }
  // Desktop: integrated + brainless per platform. macOS rows exist
  // only when Apple signing is fully configured (#1944 fail-closed:
  // an unsigned macOS bundle is refused by Gatekeeper as damaged).
  return {
    include: RELEASE_ASSET_MATRIX.filter(
      (row) =>
        row.class !== 'headless' &&
        !row.target?.match(/android|ios/) &&
        (appleSigningConfigured || !row.label.startsWith('macos')),
    ).map((row) => ({
      class: row.class,
      label: row.label,
      runner: row.runner,
      target: row.target,
      bundles: row.bundles,
    })),
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const matrixAt = args.indexOf('--github-matrix');
  if (matrixAt !== -1) {
    const job = args[matrixAt + 1] as 'headless' | 'desktop' | 'mobile';
    console.log(JSON.stringify(githubMatrix(job, appleSigningStatus(process.env).configured)));
  } else if (args.includes('--check-assets')) {
    const version = args[args.indexOf('--version') + 1] ?? '';
    const channel = args.includes('--dev') ? 'dev' : 'stable';
    // Asset names are the positional args; `--version <v>` and
    // `--dev` are options, and the version value is not an asset.
    const names: string[] = [];
    for (let i = args.indexOf('--check-assets') + 1; i < args.length; i++) {
      const arg = args[i] as string;
      if (arg === '--version') i++;
      else if (!arg.startsWith('--')) names.push(arg);
    }
    const problems = releaseAssetProblems(
      names,
      version,
      channel as 'stable' | 'dev',
      appleSigningStatus(process.env).configured,
    );
    for (const problem of problems) console.error(`release-assets: ${problem}`);
    process.exit(problems.length === 0 ? 0 : 1);
  } else {
    for (const row of RELEASE_ASSET_MATRIX) {
      console.log(
        `${row.class}\t${row.label}\t${row.runner}\t${row.target ?? '-'}\t${row.bundles}\t${row.pairing}\t${row.updaterManifest ?? '-'}\t${row.signing}`,
      );
    }
  }
}
