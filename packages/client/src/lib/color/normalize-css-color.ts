import { cssColorToHex } from './css-color-to-hex';

/** Normalise any CSS colour to #rrggbb[aa]; safe fallback if unparseable. */
export function normalizeCssColor(value: string, fallback: string): string {
  return cssColorToHex(value) ?? cssColorToHex(fallback) ?? '#000000';
}
