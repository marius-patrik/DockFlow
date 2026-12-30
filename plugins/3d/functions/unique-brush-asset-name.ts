import type { BrushAsset, BrushAssetMode } from './brush-assets';

/** Blender-style unique name within a mode: `Name`, `Name.001`, … */
export function uniqueBrushAssetName(
  assets: BrushAsset[],
  mode: BrushAssetMode,
  base: string,
): string {
  const names = new Set(assets.filter((a) => a.mode === mode).map((a) => a.name));
  const trimmed = base.trim().slice(0, 80) || 'Brush';
  if (!names.has(trimmed)) return trimmed;
  for (let i = 1; ; i++) {
    const candidate = `${trimmed}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}
