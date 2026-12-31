import { parseCssColor } from '@dockflow/lib/color/parse-css-color';
import { rgbaToHex } from '@dockflow/lib/color/rgba-to-hex';
import { clamp } from './colour-clamp';

/** Tint: mix toward white by (100 - tint)% — tint 100 is the full colour. */
export function tintHex(color: string, tint: number): string {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const t = clamp(tint, 0, 100) / 100;
  return rgbaToHex({
    r: rgba.r * t + 255 * (1 - t),
    g: rgba.g * t + 255 * (1 - t),
    b: rgba.b * t + 255 * (1 - t),
    a: rgba.a,
  });
}
