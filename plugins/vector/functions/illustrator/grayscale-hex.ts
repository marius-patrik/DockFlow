import { parseCssColor } from '../color/parse-css-color';
import { rgbaToHex } from '../color/rgba-to-hex';

export function grayscaleHex(color: string): string {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const y = 0.2126 * rgba.r + 0.7152 * rgba.g + 0.0722 * rgba.b;
  return rgbaToHex({ r: y, g: y, b: y, a: rgba.a });
}
