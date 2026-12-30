/**
 * Host update manifest (`host-manifest.json`) — the server/host half
 * of the update contract in
 * `.agents/requirements/update-and-version-switching.md`.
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
 *     --version 0.1.4120 --tag v4121 --sha <git-sha> --channel stable
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildHostUpdateManifest } from './build-host-update-manifest';
import { isHostUpdateAsset } from './host-update-manifest-is-host-update-asset';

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

export const CHANNELS: HostUpdateChannel[] = ['stable', 'dev', 'pinned'];

/** Server archives + web tarball are the host-installable assets. */
export const HOST_ASSET = /^dockflow-(server|web)-/;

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
