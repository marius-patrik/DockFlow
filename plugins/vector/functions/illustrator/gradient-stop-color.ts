import type { Swatch } from './model';
import { tintHex } from './tint-hex';

/** Stop/point colour following global/spot swatch links + tint. */
export function gradientStopColor(
  stop: { color: string; swatchId?: string | undefined; tint?: number | undefined },
  swatches: Swatch[],
): string {
  const swatch = stop.swatchId ? swatches.find((s) => s.id === stop.swatchId) : undefined;
  const parent = swatch?.tintOf ? swatches.find((s) => s.id === swatch.tintOf) : undefined;
  const base = parent
    ? tintHex(parent.color, swatch?.tint ?? 100)
    : swatch?.global || swatch?.kind === 'spot'
      ? swatch.color
      : stop.color;
  return stop.tint !== undefined && stop.tint < 100 ? tintHex(base, stop.tint) : base;
}
