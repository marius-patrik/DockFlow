import { parseCssColor } from '../../color/parse-css-color';
import { rgbaToHex } from '../../color/rgba-to-hex';

export function webSafeHex(color: string): string {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const snap = (v: number) => Math.round(v / 51) * 51;
  return rgbaToHex({ r: snap(rgba.r), g: snap(rgba.g), b: snap(rgba.b), a: 1 });
}
