import { finite } from './surface-finite';

/** Zebra stripe / curvature-comb analysis plan for a sheet. */
export function zebraPlan(input: {
  stripeCount?: number | undefined;
  angleDeg?: number | undefined;
  combScale?: number | undefined;
}) {
  const stripeCount = Math.min(200, Math.max(2, Math.round(finite(input.stripeCount, 24))));
  const angleDeg = finite(input.angleDeg, 45) % 180;
  const combScale = Math.max(0, finite(input.combScale, 1));
  return {
    stripeCount,
    angleDeg,
    combScale,
    // Stripe breaks at an edge reveal G1 breaks; spacing change G2.
    reads: ['stripe alignment across edge = G1', 'stripe spacing continuity = G2'],
  };
}
