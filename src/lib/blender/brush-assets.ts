import { defaultPaintBrush, normalizePaintBrush, type PaintBrush } from './paint';
import { defaultSculptBrush, normalizeSculptBrush, type SculptBrush } from './sculpt';

/** Brush assets (slice 19, parity §6): named, reusable brush
 * presets saved per mode (sculpt / vertex paint / weight paint)
 * in the scene document, so they persist with the scene in
 * Postgres and travel with it. The asset shelf in the panel and
 * the `blender.brushAsset*` procedures (auto-MCP) share this
 * normalisation: junk is repaired, names are unique per mode
 * (`.001` suffixing, Blender-style), counts are capped. */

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

/** Built-in starter assets shipped with every scene's shelf —
 * read-only presets the user can apply or duplicate by saving. */
export function builtinBrushAssets(): BrushAsset[] {
  const sculpt = defaultSculptBrush();
  const paint = defaultPaintBrush();
  return [
    {
      id: 'builtin:clay-buildup',
      name: 'Clay Buildup',
      mode: 'sculpt',
      sculptBrush: { ...sculpt, type: 'clayStrips', radius: 0.4, strength: 0.7, spacing: 0.05 },
    },
    {
      id: 'builtin:crease-sharp',
      name: 'Crease Sharp',
      mode: 'sculpt',
      sculptBrush: { ...sculpt, type: 'crease', radius: 0.25, strength: 0.8, falloff: 'sharp' },
    },
    {
      id: 'builtin:smooth-relax',
      name: 'Smooth Relax',
      mode: 'sculpt',
      sculptBrush: { ...sculpt, type: 'slideRelax', radius: 0.6, strength: 0.5 },
    },
    {
      id: 'builtin:mask-soft',
      name: 'Mask Soft',
      mode: 'sculpt',
      sculptBrush: { ...sculpt, type: 'mask', radius: 0.5, strength: 0.4, falloff: 'root' },
    },
    {
      id: 'builtin:textured-draw',
      name: 'Textured Draw',
      mode: 'sculpt',
      sculptBrush: {
        ...sculpt,
        type: 'draw',
        radius: 0.5,
        strength: 0.6,
        texture: {
          kind: 'noise',
          mapping: '3d',
          scale: 6,
          rotation: 0,
          offset: [0, 0],
          strength: 0.85,
          invert: false,
        },
      },
    },
    {
      id: 'builtin:vertex-soft',
      name: 'Vertex Soft',
      mode: 'vertex',
      paintBrush: { ...paint, mode: 'vertex', radius: 0.5, strength: 0.4 },
    },
    {
      id: 'builtin:weight-gradient',
      name: 'Weight Gradient',
      mode: 'weight',
      paintBrush: { ...paint, mode: 'weight', tool: 'gradient', radius: 0.8, strength: 1 },
    },
  ];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Repair one asset from untrusted document JSON; null when the
 * entry has no usable identity. */
export function normalizeBrushAsset(value: unknown): BrushAsset | null {
  if (!isRecord(value)) return null;
  const mode = BRUSH_ASSET_MODES.includes(value.mode as BrushAssetMode)
    ? (value.mode as BrushAssetMode)
    : 'sculpt';
  const name =
    typeof value.name === 'string' && value.name.trim() ? value.name.trim().slice(0, 80) : null;
  if (!name) return null;
  const id =
    typeof value.id === 'string' && value.id
      ? value.id.slice(0, 100)
      : `asset:${name.toLowerCase()}`;
  if (mode === 'sculpt') {
    const brush = isRecord(value.sculptBrush)
      ? normalizeSculptBrush(value.sculptBrush as unknown as SculptBrush)
      : defaultSculptBrush();
    return { id, name, mode, sculptBrush: brush };
  }
  const brush = isRecord(value.paintBrush)
    ? normalizePaintBrush(value.paintBrush as unknown as PaintBrush)
    : { ...defaultPaintBrush(), mode };
  return { id, name, mode, paintBrush: { ...brush, mode } };
}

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

export function removeBrushAsset(assets: BrushAsset[], id: string): BrushAsset[] {
  return assets.filter((a) => a.id !== id);
}
