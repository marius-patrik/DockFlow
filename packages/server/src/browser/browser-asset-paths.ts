import { ASSET_FILES } from './browser-assets';
import { resolveAssetPath } from './resolve-asset-path';

export function browserAssetPaths(): { name: string; path: string }[] {
  return Object.entries(ASSET_FILES).map(([name, asset]) => ({
    name,
    path: resolveAssetPath(asset.file),
  }));
}
