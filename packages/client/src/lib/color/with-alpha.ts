import { parseCssColor } from './parse-css-color';
import { rgbaToHex } from './rgba-to-hex';

/** Colour with its alpha replaced (0-1); unparseable input passes through. */
export function withAlpha(value: string, alpha: number): string {
  const parsed = parseCssColor(value);
  if (!parsed) return value;
  return rgbaToHex({ ...parsed, a: Math.min(1, Math.max(0, alpha)) });
}
