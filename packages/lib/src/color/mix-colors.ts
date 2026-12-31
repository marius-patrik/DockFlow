import { parseCssColor } from './parse-css-color';
import { rgbaToHex } from './rgba-to-hex';

/**
 * Mix two colours in sRGB: `amount` (0-1) of `second` over `first`,
 * alpha included. Unparseable input falls back to the parseable side.
 */
export function mixColors(first: string, second: string, amount: number): string {
  const a = parseCssColor(first);
  const b = parseCssColor(second);
  if (!a) return second;
  if (!b) return first;
  const t = Math.min(1, Math.max(0, amount));
  return rgbaToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
    a: a.a + (b.a - a.a) * t,
  });
}
