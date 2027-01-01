/**
 * Collect Tauri bundle outputs into release asset names
 * (.agents/requirements/release-assets.md). Usage:
 *   bun .dev/scripts/collect-client-assets.ts --bundle-dir <dir> \
 *     --name-prefix dockflow-brainless-v0.1.7915-macos-arm64 --out-dir <dir>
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

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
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
  mkdirSync(outDir, { recursive: true });
  const collected: string[] = [];
  for (const file of walk(bundleDir)) {
    const assetName = clientAssetName(path.basename(file), namePrefix);
    if (!assetName) continue;
    copyFileSync(file, path.join(outDir, assetName));
    collected.push(assetName);
  }
  if (collected.length === 0) {
    console.error(`collect-client-assets: no bundles found under ${bundleDir}`);
    process.exit(1);
  }
  console.log(`collect-client-assets: ${collected.sort().join(', ')}`);
}
