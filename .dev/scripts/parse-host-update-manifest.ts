import type { HostUpdateManifest } from './host-update-manifest';
import { assertChannel } from './host-update-manifest-assert-channel';
import { isHostUpdateAsset } from './host-update-manifest-is-host-update-asset';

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
