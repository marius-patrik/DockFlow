import type { Rgba01 } from './gradients';

export const mix = (a: Rgba01, b: Rgba01, f: number): Rgba01 => ({
  r: a.r + (b.r - a.r) * f,
  g: a.g + (b.g - a.g) * f,
  b: a.b + (b.b - a.b) * f,
  a: a.a + (b.a - a.a) * f,
});
