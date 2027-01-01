import type { HostAssetDigest, HostUpdateAsset, HostUpdateManifest } from './host-update-manifest';
import { assertChannel } from './host-update-manifest-assert-channel';
import { isHostUpdateAsset } from './host-update-manifest-is-host-update-asset';
import { isReleaseTagForVersion } from './parse-release-tag';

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
  if (!isReleaseTagForVersion(input.tag, input.version)) {
    throw new Error(
      `host update manifest tag ${input.tag} does not match version ${input.version} ` +
        `(expected v${input.version} or v${input.version}-dev)`,
    );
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
