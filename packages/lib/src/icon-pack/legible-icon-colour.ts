import { mixColors } from '../color/mix-colors';
import { parseCssColor } from '../color/parse-css-color';
import type { Rgba } from '../color/rgba';
import { contrastRatio } from '../contrast/contrast-ratio';

/**
 * File icons render at 14–16 px in trees and tabs (UX §14, TODO
 * row 49), where a brand colour chosen for a logo wall can vanish:
 * near-black marks (Bun, Rust) disappear on dark surfaces and pale
 * marks (JavaScript yellow, Drizzle lime) wash out on light ones.
 * A colour is legible at that size when it holds at least 3:1
 * (WCAG large/UI) against both a white and a near-black surface —
 * a luminance band that exists, so hue is preserved and only
 * lightness moves: dark colours mix toward white, pale colours
 * toward black, stopping at the smallest mix inside the band.
 * Colours already inside the band and unparseable values pass
 * through unchanged; explicit user tints are the caller's choice
 * and never pass through here.
 */
const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };
const NEAR_BLACK: Rgba = { r: 17, g: 17, b: 17, a: 1 };
const MIN_RATIO = 3;

function legible(colour: Rgba): boolean {
  return (
    contrastRatio(colour, WHITE) >= MIN_RATIO && contrastRatio(colour, NEAR_BLACK) >= MIN_RATIO
  );
}

export function legibleIconColour(hex: string): string {
  const normalized = hex.startsWith('#') ? hex : `#${hex}`;
  const colour = parseCssColor(normalized);
  if (!colour || legible(colour)) return hex;
  const target = contrastRatio(colour, NEAR_BLACK) < MIN_RATIO ? '#ffffff' : '#000000';
  // Binary-search the smallest mix toward the target that lands
  // inside the band; the midpoint of the band is reachable from
  // either side, so the search always converges on a legible mix.
  let lo = 0;
  let hi = 1;
  for (let step = 0; step < 24; step += 1) {
    const t = (lo + hi) / 2;
    const candidate = parseCssColor(mixColors(normalized, target, t));
    if (candidate && legible(candidate)) hi = t;
    else lo = t;
  }
  return mixColors(normalized, target, hi);
}
