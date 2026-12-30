import { parseCssColor } from '@dockflow/lib/color/parse-css-color';
import { grayscaleHex } from '../grayscale-hex';
import { hexToCmyk } from '../hex-to-cmyk';
import { hexToHsb } from '../hex-to-hsb';
import { hexToLab } from '../hex-to-lab';
import type { SwatchColorMode } from '../model';
import { round2 } from './round2';
import { webSafeHex } from './web-safe-hex';

/** Read a colour's values in a definition mode. */
export function colorValues(color: string, mode: SwatchColorMode): number[] {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  switch (mode) {
    case 'cmyk': {
      const { c, m, y, k } = hexToCmyk(color);
      return [c, m, y, k].map(round2);
    }
    case 'rgb':
    case 'web': {
      const hex = mode === 'web' ? webSafeHex(color) : color;
      const parsed = parseCssColor(hex) ?? rgba;
      return [parsed.r, parsed.g, parsed.b];
    }
    case 'hsb': {
      const { h, s, b } = hexToHsb(color);
      return [h, s, b].map(round2);
    }
    case 'lab': {
      const { l, a, b } = hexToLab(color);
      return [l, a, b].map(round2);
    }
    case 'grayscale': {
      const gray = parseCssColor(grayscaleHex(color)) ?? rgba;
      return [round2((1 - gray.r / 255) * 100)];
    }
  }
}
