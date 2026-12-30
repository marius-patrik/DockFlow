import { colorToRgba01 } from '../color-to-rgba01';
import { hexToHsb } from '../hex-to-hsb';
import { hsbToHex } from '../hsb-to-hex';
import {
  type Appearance,
  type BrushDef,
  type Paint,
  solidPaint,
  type VectorDocument,
} from '../model';
import { paintBaseColor } from '../paint-base-color';
import { tintHex } from '../tint-hex';

/** Colourise brush artwork against the stroke colour (§11). */
export function colorizeAppearance(
  appearance: Appearance,
  brush: BrushDef,
  strokeColor: string | null,
  swatches: VectorDocument['swatches'],
): Appearance {
  if (brush.colorization === 'none' || !strokeColor) return structuredClone(appearance);
  const key = brush.keyColor ?? strokeColor;
  const keyHsb = hexToHsb(key);
  const strokeHsb = hexToHsb(strokeColor);
  const mapColor = (color: string): string => {
    const rgba = colorToRgba01(color);
    const luminance = 0.2126 * rgba.r + 0.7152 * rgba.g + 0.0722 * rgba.b;
    if (brush.colorization === 'tints') return tintHex(strokeColor, Math.round(luminance * 100));
    if (brush.colorization === 'tints-shades') {
      return luminance > 0.5
        ? tintHex(strokeColor, Math.round((luminance - 0.5) * 200))
        : hsbToHex({ ...strokeHsb, b: Math.max(0, strokeHsb.b * luminance * 2) });
    }
    const hsb = hexToHsb(color);
    return hsbToHex({ ...hsb, h: (hsb.h + (strokeHsb.h - keyHsb.h) + 360) % 360 });
  };
  const mapPaint = (paint: Paint): Paint => {
    const base = paintBaseColor(paint, swatches);
    return base ? solidPaint(mapColor(base)) : paint;
  };
  return {
    ...structuredClone(appearance),
    items: appearance.items.map((item) => ({ ...item, paint: mapPaint(item.paint) })),
  };
}
