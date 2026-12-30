/** Colour maths for the Vector editor (slice 2): conversions between the
 * colour modes the Colour panel offers, harmony generation, contrast. */
export interface Hsb {
  h: number; // 0..360
  s: number; // 0..100
  b: number; // 0..100
}

export interface Cmyk {
  c: number;
  m: number;
  y: number;
  k: number; // 0..100 each
}

export interface Lab {
  l: number; // 0..100
  a: number;
  b: number;
}

export type HarmonyRule =
  'complementary' | 'analogous' | 'monochromatic' | 'triad' | 'tetrad' | 'shades';
