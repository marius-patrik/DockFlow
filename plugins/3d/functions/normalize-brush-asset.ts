import { BRUSH_ASSET_MODES, type BrushAsset, type BrushAssetMode } from './brush-assets';
import { defaultPaintBrush, normalizePaintBrush, type PaintBrush } from './paint';
import { defaultSculptBrush, normalizeSculptBrush, type SculptBrush } from './sculpt';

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
