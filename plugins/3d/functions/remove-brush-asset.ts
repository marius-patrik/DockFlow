import type { BrushAsset } from './brush-assets';

export function removeBrushAsset(assets: BrushAsset[], id: string): BrushAsset[] {
  return assets.filter((a) => a.id !== id);
}
