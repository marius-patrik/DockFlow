import { parseCssColor } from '../color/parse-css-color';
import { contrastRatio } from './contrast-ratio';

/**
 * Ink (text) colour that stays WCAG AA on an arbitrary accent surface.
 * A lightness-threshold guess fails saturated mid-lightness hues
 * (cyan/green at oklch L≈0.67 carry far more luminance than blue at
 * the same L), so the choice is measured: soft near-black/near-white
 * ink when it already reaches 4.5:1, pure black/white otherwise —
 * one of those always reaches ≈4.58:1 against any colour. Accents
 * that do not parse (var()/color-mix() expressions) keep a steep
 * relative-colour threshold as the fallback.
 */
export function accentInk(accent: string): string {
  const surface = parseCssColor(accent);
  if (!surface) {
    return `oklch(from ${accent} clamp(0, calc((0.58 - l) * 10000), 1) 0 0)`;
  }
  const softDark = parseCssColor('oklch(0.12 0 0)');
  const softLight = parseCssColor('oklch(0.98 0 0)');
  if (softDark && softLight) {
    const darkRatio = contrastRatio(softDark, surface);
    const lightRatio = contrastRatio(softLight, surface);
    if (Math.max(darkRatio, lightRatio) >= 4.5) {
      return darkRatio >= lightRatio ? 'oklch(0.12 0 0)' : 'oklch(0.98 0 0)';
    }
  }
  const black = { r: 0, g: 0, b: 0, a: 1 };
  const white = { r: 255, g: 255, b: 255, a: 1 };
  return contrastRatio(black, surface) >= contrastRatio(white, surface)
    ? 'oklch(0 0 0)'
    : 'oklch(1 0 0)';
}
