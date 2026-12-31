import { parseCssColor } from './parse-css-color';
import { rgbaToHex } from './rgba-to-hex';

/**
 * Colour faded to a fraction (0-1) of its own alpha; unparseable input
 * passes through. Scaling, never replacing: theme variables are often
 * translucent by design (dark --border is white at 10%), and replacing
 * the alpha resurrects them near-opaque — withAlpha(border, 0.8) turned
 * the editor column ruler into a bright white full-height line (#1834).
 * A derived colour is never more opaque than its source variable, so
 * profiles/users keep control through the variable itself.
 */
export function withAlpha(value: string, alpha: number): string {
  const parsed = parseCssColor(value);
  if (!parsed) return value;
  return rgbaToHex({ ...parsed, a: parsed.a * Math.min(1, Math.max(0, alpha)) });
}
