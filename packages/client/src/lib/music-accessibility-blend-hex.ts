import { hexToRgb } from './hex-to-rgb';

export function blendHex(base: string, overlay: string, opacity: number): string {
  const a = hexToRgb(base) ?? { r: 0, g: 0, b: 0 };
  const b = hexToRgb(overlay) ?? { r: 0, g: 0, b: 0 };
  const mix = (x: number, y: number) => Math.round(x + (y - x) * opacity);
  const hex = (value: number) => value.toString(16).padStart(2, '0');
  return `#${hex(mix(a.r, b.r))}${hex(mix(a.g, b.g))}${hex(mix(a.b, b.b))}`;
}
