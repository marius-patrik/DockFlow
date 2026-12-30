import type { StrokeStyle, Subpath, Vec } from '../model';
import { sampleSubpath } from './sample-subpath';
import { widthAt } from './width-at';

/** Variable-width stroke outline as one closed subpath per source subpath. */
export function widthOutlineSubpaths(subpaths: Subpath[], style: StrokeStyle): Subpath[] {
  return subpaths.flatMap((sp) => {
    const samples = sampleSubpath(sp, 3);
    if (samples.length < 2) return [];
    const left: Vec[] = [];
    const right: Vec[] = [];
    for (const sample of samples) {
      const w = widthAt(style.widthPoints, sample.t, style.weight);
      left.push({
        x: sample.point.x + sample.normal.x * w.left,
        y: sample.point.y + sample.normal.y * w.left,
      });
      right.push({
        x: sample.point.x - sample.normal.x * w.right,
        y: sample.point.y - sample.normal.y * w.right,
      });
    }
    const ring = sp.closed ? [...left, ...right.reverse()] : [...left, ...right.reverse()];
    return [{ closed: true, anchors: ring.map((point) => ({ point })) }];
  });
}
