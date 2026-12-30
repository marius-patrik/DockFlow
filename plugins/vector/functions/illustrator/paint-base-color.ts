import type { Paint, Swatch } from './model';
import { tintHex } from './tint-hex';

/** Resolve a paint's base colour, following global-swatch links + tint. */
export function paintBaseColor(paint: Paint, swatches: Swatch[]): string | null {
  if (paint.type === 'solid') {
    const swatch = paint.swatchId ? swatches.find((s) => s.id === paint.swatchId) : undefined;
    // Tint swatches (§8) resolve live from their global/spot parent.
    const parent = swatch?.tintOf ? swatches.find((s) => s.id === swatch.tintOf) : undefined;
    const color = parent
      ? tintHex(parent.color, swatch?.tint ?? 100)
      : swatch?.global
        ? swatch.color
        : paint.color;
    return paint.tint !== undefined && paint.tint < 100 ? tintHex(color, paint.tint) : color;
  }
  if (paint.type === 'gradient') return paint.stops[0]?.color ?? null;
  if (paint.type === 'pattern') return paint.foreground;
  return null;
}
