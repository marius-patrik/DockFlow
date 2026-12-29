import { parseCssColor } from './parse-css-color';
import { rgbaToHex } from './rgba-to-hex';

/** Normalise any parseable CSS colour to hex(+alpha); null if unparseable. */
export function cssColorToHex(value: string): string | null {
  const parsed = parseCssColor(value);
  return parsed ? rgbaToHex(parsed) : null;
}
