import type { CadSketchEntity } from '../../cad-types';
import type { SketchPoint } from './part-01';
import { rotatePt } from './rotate-pt';

/** Ellipse as quadrant arcs through axis points (stated approximation). */
export function buildEllipse(
  centre: SketchPoint,
  rx: number,
  ry: number,
  rotationDeg = 0,
  arcSweepDeg = 360,
): CadSketchEntity[] {
  const pt = (deg: number): SketchPoint => {
    const r = (deg * Math.PI) / 180;
    return rotatePt(
      [centre[0] + rx * Math.cos(r), centre[1] + ry * Math.sin(r)],
      centre,
      rotationDeg,
    );
  };
  const steps = Math.max(1, Math.round(arcSweepDeg / 90));
  const out: CadSketchEntity[] = [];
  for (let i = 0; i < steps; i++) {
    const start = (arcSweepDeg / steps) * i;
    const mid = start + arcSweepDeg / steps / 2;
    const end = start + arcSweepDeg / steps;
    const [s, m, e] = [pt(start), pt(mid), pt(end)];
    out.push({ type: 'arc', x1: s[0], y1: s[1], xm: m[0], ym: m[1], x2: e[0], y2: e[1] });
  }
  return out;
}
