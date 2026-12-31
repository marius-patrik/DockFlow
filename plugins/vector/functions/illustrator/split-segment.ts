import type { Anchor } from './model';
import { lerp } from './path-ops-lerp';

/** Split one cubic segment at t (de Casteljau); returns the inserted anchor. */
export function splitSegment(a: Anchor, b: Anchor, t = 0.5): { a: Anchor; mid: Anchor; b: Anchor } {
  const c1 = a.outHandle ?? a.point;
  const c2 = b.inHandle ?? b.point;
  const p01 = lerp(a.point, c1, t);
  const p12 = lerp(c1, c2, t);
  const p23 = lerp(c2, b.point, t);
  const p012 = lerp(p01, p12, t);
  const p123 = lerp(p12, p23, t);
  const mid = lerp(p012, p123, t);
  const curved = Boolean(a.outHandle || b.inHandle);
  return {
    a: { ...a, outHandle: curved ? p01 : undefined },
    mid: curved ? { point: mid, inHandle: p012, outHandle: p123, smooth: true } : { point: mid },
    b: { ...b, inHandle: curved ? p23 : undefined },
  };
}
