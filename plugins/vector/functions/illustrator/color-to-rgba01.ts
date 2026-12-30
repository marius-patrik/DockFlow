import { parseCssColor } from '@dockflow/lib/color/parse-css-color';
import type { Rgba01 } from './appearance';

export function colorToRgba01(color: string, opacity = 1): Rgba01 {
  const rgba = parseCssColor(color);
  if (!rgba) return { r: 0.2, g: 0.2, b: 0.2, a: opacity };
  return { r: rgba.r / 255, g: rgba.g / 255, b: rgba.b / 255, a: rgba.a * opacity };
}
