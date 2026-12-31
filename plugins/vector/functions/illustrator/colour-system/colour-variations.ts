import { hexToHsb } from '../hex-to-hsb';
import { hsbToHex } from '../hsb-to-hex';
import { tintHex } from '../tint-hex';
import { clamp } from './clamp';
import type { VariationKind } from './colour-system-types';

export function colourVariations(base: string, kind: VariationKind): string[][] {
  const { h, s, b } = hexToHsb(base);
  const at = (dh: number, ds: number, db: number) =>
    hsbToHex({ h: h + dh, s: clamp(s + ds, 0, 100), b: clamp(b + db, 0, 100) });
  const rows =
    kind === 'tints-shades'
      ? [0.25, 0.5, 0.75, 1].map((t) => [tintHex(base, t * 100), at(0, 0, -(1 - t) * 60)])
      : kind === 'warm-cool'
        ? [-30, -15, 0, 15, 30].map((dh) => [at(dh, 0, 0), at(-dh, -10, 10)])
        : [-40, -20, 0, 20, 40].map((ds) => [at(0, ds, 0), at(0, ds, ds > 0 ? -10 : 15)]);
  // Rows render as colour-keyed swatches: the t=1 tints/shades row
  // is [base, base], and clamped channels can collapse other rows
  // too. A duplicate swatch carries no information; drop it.
  return rows.map((row) => [...new Set(row)]);
}
