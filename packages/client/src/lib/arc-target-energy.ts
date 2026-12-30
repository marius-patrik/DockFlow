import type { EnergyArc } from './music-automix';

/** Target energy (0..1) at a position in the set for each arc shape. */
export function arcTargetEnergy(arc: EnergyArc, position: number, length: number): number {
  const t = length <= 1 ? 0 : position / (length - 1);
  switch (arc) {
    case 'build':
      return 0.35 + 0.55 * t;
    case 'cooldown':
      return 0.85 - 0.5 * t;
    case 'peak':
      return 0.45 + 0.5 * Math.sin(Math.PI * t);
    default:
      return 0.6;
  }
}
