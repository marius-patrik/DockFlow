import { colorToRgba01 } from './color-to-rgba01';
import { rgba01ToHex } from './rgba01-to-hex';
import { clamp } from './three-d-clamp';

/** Apply a shade multiplier to a hex colour (clamped per channel). */
export function shadeColor(color: string, shade: number): string {
  const rgba = colorToRgba01(color);
  return rgba01ToHex({
    r: clamp(rgba.r * shade, 0, 1),
    g: clamp(rgba.g * shade, 0, 1),
    b: clamp(rgba.b * shade, 0, 1),
    a: 1,
  });
}
