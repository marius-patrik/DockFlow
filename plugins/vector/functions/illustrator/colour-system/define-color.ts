import { rgbaToHex } from '@dockflow/lib/color/rgba-to-hex';
import { cmykToHex } from '../cmyk-to-hex';
import { hsbToHex } from '../hsb-to-hex';
import type { SwatchColorMode } from '../model';
import { clamp } from './clamp';
import { labToHex } from './lab-to-hex';
import { webSafeHex } from './web-safe-hex';

/** Define a colour from mode values → resolved hex. */
export function defineColor(mode: SwatchColorMode, values: number[]): string {
  const v = values.map((n) => (Number.isFinite(n) ? n : 0));
  switch (mode) {
    case 'cmyk':
      return cmykToHex({ c: v[0] ?? 0, m: v[1] ?? 0, y: v[2] ?? 0, k: v[3] ?? 0 });
    case 'rgb':
      return rgbaToHex({
        r: clamp(v[0] ?? 0, 0, 255),
        g: clamp(v[1] ?? 0, 0, 255),
        b: clamp(v[2] ?? 0, 0, 255),
        a: 1,
      });
    case 'web':
      return webSafeHex(defineColor('rgb', v));
    case 'hsb':
      return hsbToHex({ h: v[0] ?? 0, s: v[1] ?? 0, b: v[2] ?? 0 });
    case 'lab':
      return labToHex(
        clamp(v[0] ?? 0, 0, 100),
        clamp(v[1] ?? 0, -128, 127),
        clamp(v[2] ?? 0, -128, 127),
      );
    case 'grayscale': {
      const g = clamp(v[0] ?? 0, 0, 100);
      const channel = Math.round(255 * (1 - g / 100));
      return rgbaToHex({ r: channel, g: channel, b: channel, a: 1 });
    }
  }
}
