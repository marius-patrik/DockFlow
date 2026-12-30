import { rgbaToHex } from '@dockflow/lib/color/rgba-to-hex';
import type { Hsb } from './colour';
import { clamp } from './colour-clamp';

export function hsbToHex({ h, s, b }: Hsb): string {
  const sat = clamp(s, 0, 100) / 100;
  const val = clamp(b, 0, 100) / 100;
  const c = val * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = val - c;
  const seg = Math.floor((((h % 360) + 360) % 360) / 60);
  const rgb: [number, number, number][] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const [r = 0, g = 0, bl = 0] = rgb[seg] ?? [];
  return rgbaToHex({ r: (r + m) * 255, g: (g + m) * 255, b: (bl + m) * 255, a: 1 });
}
