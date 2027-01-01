/**
 * Collect Tauri bundle outputs into release asset names
 * (.agents/requirements/release-assets.md). Usage:
 *   bun .dev/scripts/collect-client-assets.ts --bundle-dir <dir> \
 *     --name-prefix dockflow-brainless-v0.1.7915-dev-macos-arm64 \
 *     --version 0.1.7915 --out-dir <dir>
 * With `--version`, every bundle filename carrying a version must
 * carry exactly it and the asset prefix must name `v<version>`:
 * an installer stamped with a different version than the release
 * it ships in is the update-forever bug (issue #1905), refused here
 * before anything is collected.
 */
import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

/** Map a Tauri bundle file to its release asset name, or null to skip. */
export function clientAssetName(fileName: string, namePrefix: string): string | null {
  const lower = fileName.toLowerCase();
  // Updater signatures ride beside their bundle (TODO 111):
  // `Dockflow.app.tar.gz.sig` -> `<prefix>.app.tar.gz.sig`.
  if (lower.endsWith('.sig')) {
    const bundle = clientAssetName(fileName.slice(0, -'.sig'.length), namePrefix);
    return bundle ? `${bundle}.sig` : null;
  }
  if (lower.endsWith('.app.tar.gz')) return `${namePrefix}.app.tar.gz`;
  if (lower.endsWith('.dmg')) return `${namePrefix}.dmg`;
  if (lower.endsWith('.msi')) return `${namePrefix}.msi`;
  if (lower.endsWith('.exe')) return `${namePrefix}-setup.exe`;
  if (lower.endsWith('.deb')) return `${namePrefix}.deb`;
  if (lower.endsWith('.rpm')) return `${namePrefix}.rpm`;
  if (lower.endsWith('.appimage')) return `${namePrefix}.AppImage`;
  if (lower.endsWith('.apk')) return `${namePrefix}.apk`;
  if (lower.endsWith('.aab')) return `${namePrefix}.aab`;
  if (lower.endsWith('.app.tar.gz')) return `${namePrefix}.app.tar.gz`;
  return null;
}

/** Version embedded in a Tauri bundle filename, or null when it carries none (.app.tar.gz). */
export function bundleVersion(fileName: string): string | null {
  return /[_-](\d+\.\d+\.\d+)(?:[_.-]|$)/.exec(fileName)?.[1] ?? null;
}

/**
 * Bundle outputs only: files directly inside a bundle-type
 * directory (`bundle/deb/*.deb`, `bundle/appimage/*.AppImage`,
 * `bundle/nsis/*-setup.exe`, `bundle/macos/*.app.tar.gz`, …).
 * Anything deeper is not a bundle output — Tauri downloads its
 * linuxdeploy tool into `bundle/appimage/tools/` and stages the
 * whole app under `bundle/appimage/Dockflow.AppDir/`; walking
 * either mistakes tooling/app contents for bundles (run
 * 53162065632: `linuxdeploy-07333c6-x86_64.AppImage` collided
 * with the real AppImage and collection refused, issue #1953).
 */
export function listBundleFiles(bundleDir: string): string[] {
  return readdirSync(bundleDir)
    .sort()
    .flatMap((entry) => {
      const full = path.join(bundleDir, entry);
      if (!statSync(full).isDirectory()) return [full];
      return readdirSync(full)
        .sort()
        .map((child) => path.join(full, child))
        .filter((child) => !statSync(child).isDirectory());
    });
}

export interface PlannedClientAsset {
  file: string;
  assetName: string;
}

/**
 * Plan the collection, refusing (throwing, naming the offender) when
 * a bundle carries a version other than the release version, or when
 * two bundles map to the same asset name — the stale-bundle-in-a-
 * restored-target-cache case (run 53120815176: fresh
 * `Dockflow_0.1.8328_x64_en-US.msi` beside a cached
 * `Dockflow_0.1.0_x64_en-US.msi`), where collecting either one
 * silently would ship whichever the walk visited last.
 */
export function planClientAssets(
  files: string[],
  namePrefix: string,
  version: string | null,
): PlannedClientAsset[] {
  const planned: PlannedClientAsset[] = [];
  const byAssetName = new Map<string, string>();
  for (const file of files) {
    const assetName = clientAssetName(path.basename(file), namePrefix);
    if (!assetName) continue;
    if (version !== null) {
      const carried = bundleVersion(path.basename(file));
      if (carried !== null && carried !== version) {
        throw new Error(
          `bundle ${path.basename(file)} carries version ` +
            `${carried}, release version is ${version}; refusing to collect`,
        );
      }
    }
    const previous = byAssetName.get(assetName);
    if (previous !== undefined) {
      throw new Error(
        `bundles ${path.basename(previous)} and ${path.basename(file)} both ` +
          `map to asset ${assetName}; refusing to collect either`,
      );
    }
    byAssetName.set(assetName, file);
    planned.push({ file, assetName });
  }
  return planned;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const option = (name: string): string => {
    const at = args.indexOf(name);
    const value = at === -1 ? undefined : args[at + 1];
    if (!value) throw new Error(`missing ${name}`);
    return value;
  };
  const bundleDir = path.resolve(option('--bundle-dir'));
  const namePrefix = option('--name-prefix');
  const outDir = path.resolve(option('--out-dir'));
  const versionAt = args.indexOf('--version');
  const version = versionAt === -1 ? null : (args[versionAt + 1] ?? '');
  if (version !== null && !namePrefix.includes(`-v${version}`)) {
    console.error(`collect-client-assets: asset prefix ${namePrefix} does not name v${version}`);
    process.exit(1);
  }
  mkdirSync(outDir, { recursive: true });
  let planned: PlannedClientAsset[];
  try {
    planned = planClientAssets(listBundleFiles(bundleDir), namePrefix, version);
  } catch (error) {
    console.error(`collect-client-assets: ${(error as Error).message}`);
    process.exit(1);
  }
  const collected: string[] = [];
  for (const { file, assetName } of planned) {
    copyFileSync(file, path.join(outDir, assetName));
    collected.push(assetName);
  }
  if (collected.length === 0) {
    console.error(`collect-client-assets: no bundles found under ${bundleDir}`);
    process.exit(1);
  }
  console.log(`collect-client-assets: ${collected.sort().join(', ')}`);
}
