import { rgbaToHex } from '@dockflow/lib/color/rgba-to-hex';
import { clamp } from './clamp';

/** Lab (D65) → hex; channels clamp into sRGB (see labInGamut). */
export function labToHex(l: number, a: number, b: number): string {
  const fy = (l + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (f: number) => (f ** 3 > 0.008856 ? f ** 3 : (f - 16 / 116) / 7.787);
  const x = inv(fx) * 0.95047;
  const y = l > 903.3 * 0.008856 ? fy ** 3 : l / 903.3;
  const z = inv(fz) * 1.08883;
  const linear = [
    x * 3.2406 + y * -1.5372 + z * -0.4986,
    x * -0.9689 + y * 1.8758 + z * 0.0415,
    x * 0.0557 + y * -0.204 + z * 1.057,
  ];
  const [r = 0, g = 0, bl = 0] = linear.map((v) => {
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055;
    return clamp(s, 0, 1) * 255;
  });
  return rgbaToHex({ r, g, b: bl, a: 1 });
}
