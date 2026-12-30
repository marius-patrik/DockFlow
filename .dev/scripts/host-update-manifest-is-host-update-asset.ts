import { HOST_ASSET } from './host-update-manifest';

export function isHostUpdateAsset(name: string): boolean {
  return HOST_ASSET.test(name) && !name.endsWith('.sig');
}
