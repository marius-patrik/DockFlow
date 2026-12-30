import type { CadAnimationEasing } from './render-types';

export function easingValue(easing: CadAnimationEasing, t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  switch (easing) {
    case 'ease-in':
      return clamped * clamped;
    case 'ease-out':
      return 1 - (1 - clamped) ** 2;
    case 'ease-in-out':
      return clamped < 0.5 ? 2 * clamped * clamped : 1 - (-2 * clamped + 2) ** 2 / 2;
    case 'smooth':
      return clamped * clamped * (3 - 2 * clamped);
    default:
      return clamped;
  }
}
