import type { Vec3 } from './scene-types';

export function hexToLinear(value: string): Vec3 {
  const n = Number.parseInt(value.replace('#', ''), 16);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return [channel((n >> 16) & 255), channel((n >> 8) & 255), channel(n & 255)];
}
