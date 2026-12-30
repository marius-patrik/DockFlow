import { clamp } from './video-and-more';

export function theatrePlan(viewportWidth: number, queueLength: number) {
  const width = clamp(viewportWidth, 320, 7680);
  const rail = width >= 1100 && queueLength > 0;
  const railWidth = rail ? 300 : 0;
  return {
    dimChrome: true,
    rail,
    railWidth,
    videoMaxWidth: Math.round(width - railWidth - 48),
    reason: rail ? '' : queueLength <= 0 ? 'queue empty' : 'viewport too narrow for queue rail',
  };
}
