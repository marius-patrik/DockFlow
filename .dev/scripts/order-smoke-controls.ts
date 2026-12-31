import type { SmokeControl } from './client-smoke-plan';

/** Panel controls first, then toolbar actions, shell last: the
 * per-panel click cap spends on the panel under test. Stable. */
export function orderSmokeControls<T extends SmokeControl>(controls: T[]): T[] {
  const rank = (c: SmokeControl) => (c.scope === 'panel' ? 0 : c.scope === 'toolbar' ? 1 : 2);
  return [...controls].sort((a, b) => rank(a) - rank(b));
}
