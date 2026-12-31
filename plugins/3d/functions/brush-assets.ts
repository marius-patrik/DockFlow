import type { PaintBrush } from './paint';
import type { SculptBrush } from './sculpt';

export type BrushAssetMode = 'sculpt' | 'vertex' | 'weight';

export const BRUSH_ASSET_MODES: BrushAssetMode[] = ['sculpt', 'vertex', 'weight'];

export const MAX_BRUSH_ASSETS = 200;

export interface BrushAsset {
  id: string;
  name: string;
  mode: BrushAssetMode;
  /** Present when mode is 'sculpt'. */
  sculptBrush?: SculptBrush;
  /** Present when mode is 'vertex' or 'weight'. */
  paintBrush?: PaintBrush;
}
export { builtinBrushAssets } from './builtin-brush-assets';
export { normalizeBrushAssets } from './normalize-brush-assets';
export { removeBrushAsset } from './remove-brush-asset';
export { uniqueBrushAssetName } from './unique-brush-asset-name';
export { upsertBrushAsset } from './upsert-brush-asset';
