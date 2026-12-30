import { type BrushAsset, MAX_BRUSH_ASSETS } from './brush-assets';
import { normalizeBrushAsset } from './normalize-brush-asset';

/** Repair a stored asset list: valid entries only, unique ids
 * (first wins), capped. */
export function normalizeBrushAssets(value: unknown): BrushAsset[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const assets: BrushAsset[] = [];
  for (const entry of value) {
    const asset = normalizeBrushAsset(entry);
    if (!asset || seen.has(asset.id)) continue;
    seen.add(asset.id);
    assets.push(asset);
    if (assets.length >= MAX_BRUSH_ASSETS) break;
  }
  return assets;
}
