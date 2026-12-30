import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { buildLineChain } from './build-line-chain';
import { dot } from './dot';
import { len } from './len';
import type { SketchPoint } from './part-01';
import { perp } from './perp';
import { scalePt } from './scale-pt';
import { sub } from './sub';
import { unit } from './unit';

export function buildRectangle(
  mode: 'corner' | 'centre' | 'three-point',
  a: SketchPoint,
  b: SketchPoint,
  c?: SketchPoint,
): CadSketchEntity[] {
  if (mode === 'corner') {
    return buildLineChain([a, [b[0], a[1]], b, [a[0], b[1]]], true);
  }
  if (mode === 'centre') {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    return buildLineChain(
      [
        [a[0] - dx, a[1] - dy],
        [a[0] + dx, a[1] - dy],
        [a[0] + dx, a[1] + dy],
        [a[0] - dx, a[1] + dy],
      ],
      true,
    );
  }
  // three-point: a→b is one edge, c sets the adjacent edge direction/depth
  const edge = sub(b, a);
  const depth = c ? dot(sub(c, a), unit(perp(edge))) : len(edge);
  const off = scalePt(unit(perp(edge)), depth);
  return buildLineChain([a, b, add(b, off), add(a, off)], true);
}
