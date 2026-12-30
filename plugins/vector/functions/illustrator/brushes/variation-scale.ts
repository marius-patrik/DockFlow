import type { BrushDef, StrokeStyle } from '../model';
import type { PathSample } from './brush-types';
import { seededUnit } from './seeded-unit';

export function variationScale(brush: BrushDef, sample: PathSample, style: StrokeStyle): number {
  const amount = brush.variationAmount / 100;
  switch (brush.variation) {
    case 'random':
      return 1 - amount / 2 + seededUnit(sample.distance * 7 + sample.point.x) * amount;
    case 'pressure': {
      const samples = style.pressureSamples;
      if (!samples || samples.length === 0) return 1;
      const index = Math.min(samples.length - 1, Math.floor(sample.t * samples.length));
      return Math.max(0.05, 1 - amount + amount * (samples[index] ?? 1));
    }
    case 'tilt':
    case 'bearing':
    case 'rotation': {
      // No live stylus tilt in the model; path direction drives the
      // variation, matching how a tilted pen tracks stroke direction.
      const angle = Math.atan2(sample.tangent.y, sample.tangent.x);
      return 1 - amount / 2 + Math.abs(Math.sin(angle - (brush.angle * Math.PI) / 180)) * amount;
    }
    default:
      return 1;
  }
}
