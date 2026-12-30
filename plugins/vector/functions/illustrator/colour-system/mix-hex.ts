import { parseCssColor } from '@dockflow/lib/color/parse-css-color';
import { rgbaToHex } from '@dockflow/lib/color/rgba-to-hex';

export const mixHex = (a: string, b: string, t: number): string => {
  const ca = parseCssColor(a) ?? { r: 0, g: 0, b: 0, a: 1 };
  const cb = parseCssColor(b) ?? { r: 0, g: 0, b: 0, a: 1 };
  return rgbaToHex({
    r: ca.r + (cb.r - ca.r) * t,
    g: ca.g + (cb.g - ca.g) * t,
    b: ca.b + (cb.b - ca.b) * t,
    a: 1,
  });
};
