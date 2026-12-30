import { hexToCmyk } from '../hex-to-cmyk';
import { hexToHsb } from '../hex-to-hsb';

/** Print gamut warning: saturated RGB colours CMYK cannot reach. */
export function gamutWarning(color: string): string | null {
  const { s, b } = hexToHsb(color);
  const cmyk = hexToCmyk(color);
  const totalInk = cmyk.c + cmyk.m + cmyk.y + cmyk.k;
  if (s > 85 && b > 75) return 'Out of CMYK gamut — will dull in print';
  if (totalInk > 300) return `Total ink ${Math.round(totalInk)}% exceeds 300%`;
  return null;
}
