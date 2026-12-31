import { type BrushAsset, MAX_BRUSH_ASSETS } from './brush-assets';
import { normalizeBrushAsset } from './normalize-brush-asset';
import { uniqueBrushAssetName } from './unique-brush-asset-name';

/** Insert or replace an asset (matched by id). Saving over a
 * built-in id creates a user copy instead of mutating the
 * built-in. Returns the new list; throws past the cap. */
export function upsertBrushAsset(assets: BrushAsset[], incoming: BrushAsset): BrushAsset[] {
  const normalized = normalizeBrushAsset(incoming);
  if (!normalized) throw new Error('Brush asset needs a name');
  const isBuiltin = normalized.id.startsWith('builtin:');
  const existing = isBuiltin ? -1 : assets.findIndex((a) => a.id === normalized.id);
  if (existing >= 0) {
    const next = [...assets];
    next[existing] = normalized;
    return next;
  }
  if (assets.length >= MAX_BRUSH_ASSETS) {
    throw new Error(`Brush asset limit reached (${MAX_BRUSH_ASSETS})`);
  }
  const asset = {
    ...normalized,
    id: isBuiltin ? `asset:${crypto.randomUUID()}` : normalized.id,
    name: uniqueBrushAssetName(assets, normalized.mode, normalized.name),
  };
  return [...assets, asset];
}
