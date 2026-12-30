import { parseCssColor } from '@dockflow/lib/color/parse-css-color';
import type { Lab } from './colour';

export function hexToLab(color: string): Lab {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const linear = [rgba.r, rgba.g, rgba.b].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = linear;
  const xyz = [
    (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047,
    r * 0.2126 + g * 0.7152 + b * 0.0722,
    (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883,
  ];
  const f = xyz.map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return {
    l: 116 * (f[1] ?? 0) - 16,
    a: 500 * ((f[0] ?? 0) - (f[1] ?? 0)),
    b: 200 * ((f[1] ?? 0) - (f[2] ?? 0)),
  };
}
