import { clampToByte } from './clamp-to-byte';
import type { Rgba } from './rgba';

export function rgbaToHex({ r, g, b, a }: Rgba): string {
  const part = (value: number) => clampToByte(value).toString(16).padStart(2, '0');
  const base = `#${part(r)}${part(g)}${part(b)}`;
  return a >= 1 ? base : `${base}${part(a * 255)}`;
}
