import type { BrushDef, StrokeStyle, Subpath, Vec } from '../model';
import { sampleSubpath } from './sample-subpath';
import { variationScale } from './variation-scale';

/** Calligraphic swept-nib outline. */
export function calligraphicSubpaths(
  subpaths: Subpath[],
  brush: BrushDef,
  style: StrokeStyle,
): Subpath[] {
  const rad = (brush.angle * Math.PI) / 180;
  const u = { x: Math.cos(rad), y: Math.sin(rad) };
  const v = { x: -Math.sin(rad), y: Math.cos(rad) };
  return subpaths.flatMap((sp) => {
    const samples = sampleSubpath(sp, 3);
    if (samples.length < 2) return [];
    const side = (sign: 1 | -1): Vec[] =>
      samples.map((sample) => {
        const scale = variationScale(brush, sample, style) * (style.weight / 2 || 1);
        const a = (brush.diameter / 2) * scale;
        const b = (a * Math.max(brush.roundness, 1)) / 100;
        const n = { x: sample.normal.x * sign, y: sample.normal.y * sign };
        const nu = n.x * u.x + n.y * u.y;
        const nv = n.x * v.x + n.y * v.y;
        const denom = Math.sqrt(a * a * nu * nu + b * b * nv * nv) || 1;
        const support = {
          x: (a * a * nu * u.x + b * b * nv * v.x) / denom,
          y: (a * a * nu * u.y + b * b * nv * v.y) / denom,
        };
        return { x: sample.point.x + support.x, y: sample.point.y + support.y };
      });
    const ring = [...side(1), ...side(-1).reverse()];
    return [{ closed: true, anchors: ring.map((point) => ({ point })) }];
  });
}
