import { hexRgb } from '@dockflow/lib/slide/slide-design-hex-rgb';
import { rgbHex } from '@dockflow/lib/slide/slide-design-rgb-hex';

/** Rotate hue by degrees, keeping saturation/lightness (accent ramp). */
export function rotateHue(hex: string, degrees: number): string {
  const [r, g, b] = hexRgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return hex;
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  h = (((h + degrees) % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const seg: [number, number, number][] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const [rr, gg, bb] = seg[Math.floor(h / 60) % 6] ?? [0, 0, 0];
  return rgbHex((rr + m) * 255, (gg + m) * 255, (bb + m) * 255);
}
