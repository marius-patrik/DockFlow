import type { ShapeSpec } from './shapes';
import { clamp } from './shapes-clamp';

/** Arrow keys during a shape drag adjust sides/points/radius. */
export function arrowAdjustShape(
  spec: ShapeSpec,
  key: 'up' | 'down' | 'left' | 'right',
): ShapeSpec {
  const delta = key === 'up' || key === 'right' ? 1 : -1;
  if (spec.kind === 'polygon' || spec.kind === 'star') {
    return {
      ...spec,
      sides: clamp(Math.round(spec.sides ?? (spec.kind === 'star' ? 5 : 6)) + delta, 3, 1000),
    };
  }
  if (spec.kind === 'rounded-rectangle' || spec.kind === 'rectangle') {
    return { ...spec, cornerRadius: clamp((spec.cornerRadius ?? 0) + delta, 0, 100000) };
  }
  if (spec.kind === 'spiral')
    return { ...spec, segments: clamp((spec.segments ?? 10) + delta, 1, 200) };
  if (spec.kind === 'rectangular-grid') {
    return key === 'up' || key === 'down'
      ? { ...spec, rows: clamp((spec.rows ?? 4) + delta, 0, 500) }
      : { ...spec, columns: clamp((spec.columns ?? 4) + delta, 0, 500) };
  }
  return spec;
}
