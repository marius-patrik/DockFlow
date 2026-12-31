import type { Appearance, Paint } from './model';

/** Topmost fill/stroke paint — the fill/stroke proxy values. */
export function proxyPaint(appearance: Appearance, kind: 'fill' | 'stroke'): Paint {
  return appearance.items.find((i) => i.kind === kind)?.paint ?? { type: 'none' };
}
