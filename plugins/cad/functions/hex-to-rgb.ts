import type { Vec3 } from './render';

export function hexToRgb(hex: string): Vec3 {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return [0.7, 0.7, 0.7];
  const value = Number.parseInt(match[1] ?? '', 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}
