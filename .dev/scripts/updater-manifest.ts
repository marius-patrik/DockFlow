/**
 * Tauri updater manifest (`latest.json`, TODO 111). The release job
 * runs this over the collected assets: every signed updater bundle
 * (`<asset>.sig` present) becomes one platform entry pointing at the
 * versioned release asset; the manifest itself is published on the
 * release and mirrored to the rolling `updater` release the app's
 * endpoint reads. Usage:
 *   bun .dev/scripts/updater-manifest.ts --assets-dir release-assets \
 *     --version 0.1.7915 --tag v0.1.7915
 * Refuses to emit when the tag is not `v<version>[-dev]` or any
 * included signature's trusted-comment version differs from
 * `--version`: a manifest ahead of the bundles it points at offers
 * the same update forever (issue #1905).
 * Writes `<assets-dir>/latest.json`, or nothing when no signatures
 * exist (unsigned release: the endpoint keeps the previous signed
 * manifest, clients simply see no newer signed update).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isReleaseTagForVersion } from './parse-release-tag';
import { signatureVersion } from './signature-version';

export interface UpdaterPlatform {
  signature: string;
  url: string;
}

export interface UpdaterManifest {
  version: string;
  notes: string;
  pub_date: string;
  platforms: Record<string, UpdaterPlatform>;
}

/** Release-asset label -> Tauri updater platform key + bundle suffix. */
const PLATFORMS: Record<string, { key: string; suffix: string }> = {
  'macos-arm64': { key: 'darwin-aarch64', suffix: '.app.tar.gz' },
  'macos-x64': { key: 'darwin-x86_64', suffix: '.app.tar.gz' },
  'windows-x64': { key: 'windows-x86_64', suffix: '-setup.exe' },
  'windows-arm64': { key: 'windows-aarch64', suffix: '-setup.exe' },
  'linux-x64': { key: 'linux-x86_64', suffix: '.AppImage' },
  'linux-arm64': { key: 'linux-aarch64', suffix: '.AppImage' },
};

const repoSlug = process.env.DOCKFLOW_GITHUB_REPO ?? 'marius-patrik/DockFlow';
const RELEASE_BASE = `https://github.com/${repoSlug}/releases/download`;

/**
 * Build the manifest from asset names + signature contents. Pure:
 * `signatures` maps `<asset>.sig` file name to its contents.
 */
export function buildUpdaterManifest(input: {
  version: string;
  tag: string;
  /** Asset class this manifest updates; brainless is the legacy latest.json. */
  assetClass?: 'brainless' | 'integrated';
  pubDate: string;
  signatures: Record<string, string>;
  notes?: string;
}): UpdaterManifest | null {
  if (!/^\d+\.\d+\.[1-9]\d*$/.test(input.version)) {
    throw new Error(
      `updater manifest version must be <major>.<minor>.<build>, got ${input.version}`,
    );
  }
  if (!isReleaseTagForVersion(input.tag, input.version)) {
    throw new Error(
      `updater manifest tag ${input.tag} does not match version ${input.version} ` +
        `(expected v${input.version} or v${input.version}-dev)`,
    );
  }
  const platforms: Record<string, UpdaterPlatform> = {};
  for (const [label, { key, suffix }] of Object.entries(PLATFORMS)) {
    const asset = `dockflow-${input.assetClass ?? 'brainless'}-${input.tag}-${label}${suffix}`;
    const signature = input.signatures[`${asset}.sig`]?.trim();
    if (!signature) continue;
    const signedVersion = signatureVersion(signature);
    if (signedVersion !== input.version) {
      throw new Error(
        `updater signature ${asset}.sig was made for version ` +
          `${signedVersion ?? '(none in trusted comment)'}, manifest version is ` +
          `${input.version}; refusing to publish a manifest the bundles cannot satisfy`,
      );
    }
    platforms[key] = { signature, url: `${RELEASE_BASE}/${input.tag}/${asset}` };
  }
  if (Object.keys(platforms).length === 0) return null;
  return {
    version: input.version,
    notes:
      input.notes?.trim() ||
      `Dockflow ${input.version} — see the GitHub release for the changelog.`,
    pub_date: input.pubDate,
    platforms,
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const option = (name: string): string => {
    const at = args.indexOf(name);
    const value = at === -1 ? undefined : args[at + 1];
    if (!value) throw new Error(`missing ${name}`);
    return value;
  };
  const assetsDir = path.resolve(option('--assets-dir'));
  const signatures: Record<string, string> = {};
  if (existsSync(assetsDir)) {
    for (const entry of readdirSync(assetsDir)) {
      if (entry.endsWith('.sig')) {
        signatures[entry] = readFileSync(path.join(assetsDir, entry), 'utf8');
      }
    }
  }
  let wrote = 0;
  for (const assetClass of ['brainless', 'integrated'] as const) {
    const manifest = buildUpdaterManifest({
      version: option('--version'),
      tag: option('--tag'),
      assetClass,
      pubDate: new Date().toISOString(),
      signatures,
    });
    if (!manifest) continue;
    const body = `${JSON.stringify(manifest, null, 2)}\n`;
    writeFileSync(path.join(assetsDir, `latest-${assetClass}.json`), body);
    // Legacy endpoint name: pre-matrix clients are brainless clients.
    if (assetClass === 'brainless') writeFileSync(path.join(assetsDir, 'latest.json'), body);
    wrote += 1;
    console.log(
      `updater-manifest: latest-${assetClass}.json for ${Object.keys(manifest.platforms).sort().join(', ')}`,
    );
  }
  if (wrote === 0) {
    console.log('updater-manifest: no signed updater bundles, manifests skipped');
  }
}
