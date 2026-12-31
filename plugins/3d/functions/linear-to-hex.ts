import type { Vec3 } from './scene-types';

export function linearToHex(rgb: Vec3): string {
  const channel = (v: number) => {
    const s = Math.min(1, Math.max(0, v));
    const srgb = s <= 0.0031308 ? s * 12.92 : 1.055 * s ** (1 / 2.4) - 0.055;
    return Math.round(srgb * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(rgb[0])}${channel(rgb[1])}${channel(rgb[2])}`;
}
