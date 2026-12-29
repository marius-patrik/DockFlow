/**
 * Host update manifest (`host-manifest.json`) — the server/host half
 * of the update contract in
 * `.agents/notes/plans/update-and-version-switching.md`.
 *
 * The release job runs this over the collected assets: every server
 * archive and the web client tarball becomes one asset entry with
 * its release URL, SHA-256 and size. CI then signs the manifest
 * bytes with the shipped client updater key (the
 * `TAURI_SIGNING_PRIVATE_KEY` CI secret, via the Tauri signer —
 * decision D1, one signing custody for client and host manifests),
 * publishing `host-manifest.json` + `host-manifest.json.sig` on the
 * release and mirroring both to the rolling `updater` release.
 * Hosts verify with `.dev/scripts/verify-host-update-manifest.ts`
 * against the pubkey in `apps/native/tauri.conf.json` before
 * trusting any URL or checksum in it; there is no unsigned host
 * manifest path when the signing secret exists, and no manifest is
 * mirrored when it does not (same honest-unsigned rule as the
 * client `latest.json`).
 *
 *   bun .dev/scripts/host-update-manifest.ts --assets-dir release-assets \
 *     --version 0.0.4121 --tag v4121 --sha <git-sha> --channel stable
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export type HostUpdateChannel = 'stable' | 'dev' | 'pinned';

export interface HostUpdateAsset {
  url: string;
  sha256: string;
  size: number;
}

export interface HostUpdateManifest {
  schema: 1;
  kind: 'dockflow-host-update';
  channel: HostUpdateChannel;
  version: string;
  tag: string;
  sha: string;
  pub_date: string;
  assets: Record<string, HostUpdateAsset>;
}

export interface HostAssetDigest {
  name: string;
  sha256: string;
  size: number;
}

const CHANNELS: HostUpdateChannel[] = ['stable', 'dev', 'pinned'];
/** Server archives + web tarball are the host-installable assets. */
const HOST_ASSET = /^dockflow-(server|web)-/;

function isHostUpdateAsset(name: string): boolean {
  return HOST_ASSET.test(name) && !name.endsWith('.sig');
}

function assertChannel(channel: string): HostUpdateChannel {
  if (!(CHANNELS as string[]).includes(channel)) {
    throw new Error(`host update channel "${channel}" is not one of ${CHANNELS.join('|')}`);
  }
  return channel as HostUpdateChannel;
}

/**
 * Build the manifest from asset digests. Pure: the CLI supplies
 * name/sha256/size per file in the assets dir; non-host assets
 * (client bundles, signatures, checksums) are filtered out.
 */
export function buildHostUpdateManifest(input: {
  version: string;
  tag: string;
  sha: string;
  channel: string;
  pubDate: string;
  repoSlug?: string;
  assets: HostAssetDigest[];
}): HostUpdateManifest {
  const channel = assertChannel(input.channel);
  if (!input.version.trim() || !input.tag.trim() || !input.sha.trim()) {
    throw new Error('host update manifest needs a version, tag and git sha');
  }
  const repoSlug = input.repoSlug?.trim() || 'marius-patrik/DockFlow';
  const assets: Record<string, HostUpdateAsset> = {};
  for (const asset of [...input.assets].sort((a, b) => a.name.localeCompare(b.name))) {
    if (!isHostUpdateAsset(asset.name)) continue;
    if (!/^[0-9a-f]{64}$/.test(asset.sha256)) {
      throw new Error(`asset ${asset.name} has no valid sha256 digest`);
    }
    if (!Number.isSafeInteger(asset.size) || asset.size <= 0) {
      throw new Error(`asset ${asset.name} has no valid size`);
    }
    if (assets[asset.name]) throw new Error(`duplicate host asset ${asset.name}`);
    assets[asset.name] = {
      url: `https://github.com/${repoSlug}/releases/download/${input.tag}/${asset.name}`,
      sha256: asset.sha256,
      size: asset.size,
    };
  }
  if (Object.keys(assets).length === 0) {
    throw new Error('no host assets (dockflow-server-*/dockflow-web-*) to put in the manifest');
  }
  return {
    schema: 1,
    kind: 'dockflow-host-update',
    channel,
    version: input.version,
    tag: input.tag,
    sha: input.sha,
    pub_date: input.pubDate,
    assets,
  };
}

/** Validate a parsed manifest; throws a specific error per defect. */
export function parseHostUpdateManifest(value: unknown): HostUpdateManifest {
  if (typeof value !== 'object' || value === null) {
    throw new Error('host update manifest is not a JSON object');
  }
  const manifest = value as Partial<HostUpdateManifest>;
  if (manifest.schema !== 1 || manifest.kind !== 'dockflow-host-update') {
    throw new Error('host update manifest schema/kind is not 1/dockflow-host-update');
  }
  const channel = assertChannel(String(manifest.channel ?? ''));
  for (const field of ['version', 'tag', 'sha', 'pub_date'] as const) {
    if (typeof manifest[field] !== 'string' || !manifest[field]) {
      throw new Error(`host update manifest is missing ${field}`);
    }
  }
  if (typeof manifest.assets !== 'object' || manifest.assets === null) {
    throw new Error('host update manifest is missing assets');
  }
  const entries = Object.entries(manifest.assets);
  if (entries.length === 0) throw new Error('host update manifest lists no assets');
  for (const [name, asset] of entries) {
    if (!isHostUpdateAsset(name)) {
      throw new Error(`host update manifest asset ${name} is not a host asset`);
    }
    if (typeof asset?.url !== 'string' || !asset.url.startsWith('https://')) {
      throw new Error(`host update manifest asset ${name} has no https url`);
    }
    if (!/^[0-9a-f]{64}$/.test(asset.sha256 ?? '')) {
      throw new Error(`host update manifest asset ${name} has no valid sha256`);
    }
    if (!Number.isSafeInteger(asset.size) || asset.size <= 0) {
      throw new Error(`host update manifest asset ${name} has no valid size`);
    }
  }
  return { ...(manifest as HostUpdateManifest), channel };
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
  const digests: HostAssetDigest[] = readdirSync(assetsDir)
    .filter((name) => isHostUpdateAsset(name) && statSync(path.join(assetsDir, name)).isFile())
    .sort()
    .map((name) => {
      const bytes = readFileSync(path.join(assetsDir, name));
      return {
        name,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        size: bytes.length,
      };
    });
  const manifest = buildHostUpdateManifest({
    version: option('--version'),
    tag: option('--tag'),
    sha: option('--sha'),
    channel: args.includes('--channel') ? option('--channel') : 'stable',
    pubDate: new Date().toISOString(),
    ...(process.env.DOCKFLOW_GITHUB_REPO ? { repoSlug: process.env.DOCKFLOW_GITHUB_REPO } : {}),
    assets: digests,
  });
  const out = args.includes('--out')
    ? path.resolve(option('--out'))
    : path.join(assetsDir, 'host-manifest.json');
  writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(
    `host-update-manifest: ${manifest.channel} ${manifest.tag} ` +
      `(${Object.keys(manifest.assets).length} asset(s)) -> ${out}`,
  );
}
