import type { PatternPaint } from './model';

export function samplePatternMotif(paint: PatternPaint, u: number, v: number): boolean {
  switch (paint.motif) {
    case 'stripes':
      return u < 0.5;
    case 'checker':
      return (Math.floor(u * 2) + Math.floor(v * 2)) % 2 === 0;
    case 'dots':
      return Math.hypot(u - 0.5, v - 0.5) < 0.28;
    case 'grid':
      return u < 0.12 || v < 0.12;
    case 'crosshatch':
      return u < 0.14 || v < 0.14 || Math.abs(u - v) < 0.1;
  }
}
