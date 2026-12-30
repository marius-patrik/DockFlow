import type { ColorReadout } from './color-readout-types';
import { hexToRgb } from './hex-to-rgb';
import { normalizeHex } from './normalize-hex';
import { srgbToLinear } from './srgb-to-linear';

export function colorReadout(hex: string, gammaAware: boolean): ColorReadout {
  const rgb = hexToRgb(hex);
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  if (delta > 0) {
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
  }
  if (hue < 0) hue += 360;
  const saturationHsv = max === 0 ? 0 : delta / max;
  const lightness = (max + min) / 2;
  const saturationHsl = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1) || 1);
  const linear = rgb.map(srgbToLinear) as [number, number, number];
  return {
    hex: normalizeHex(hex) || '#000000',
    rgb,
    hsv: [hue, saturationHsv, max],
    hsl: [hue, saturationHsl, lightness],
    linear: gammaAware ? linear : rgb,
  };
}
