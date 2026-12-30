import { parseCssColor } from '../color/parse-css-color';
import { rgbaToHex } from '../color/rgba-to-hex';

export function invertHex(color: string): string {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  return rgbaToHex({ r: 255 - rgba.r, g: 255 - rgba.g, b: 255 - rgba.b, a: rgba.a });
}
