import { describe, expect, test } from 'bun:test';
import { sketchContinuity } from '../../../packages/client/src/lib/cad/sketch-continuity';

const line = (x1: number, y1: number, x2: number, y2: number) =>
  ({ type: 'line', x1, y1, x2, y2 }) as const;
const arc = (x1: number, y1: number, xm: number, ym: number, x2: number, y2: number) =>
  ({ type: 'arc', x1, y1, xm, ym, x2, y2 }) as const;
const circle = (cx: number, cy: number, r: number) => ({ type: 'circle', cx, cy, r }) as const;

describe('cad sketch tangent/smooth/curvature continuity (row 39 CAD)', () => {
  test('line into arc at a tangent join is G1, not G2 (curvature jumps 0 to 1/r)', () => {
    // Line along +x into (0,0); arc centre (0,10) r10 leaving (0,0) along +x.
    const result = sketchContinuity({
      a: line(-10, 0, 0, 0),
      b: arc(0, 0, 10, 10, 0, 20),
    });
    expect(result).toMatchObject({
      ok: true,
      mode: 'endpoint',
      continuity: 'G1',
      curvatureA: 0,
      curvatureB: 0.1,
      satisfied: { coincident: true, tangent: true, smooth: false, curvature: false },
    });
    if (result.ok && result.mode === 'endpoint') {
      expect(result.tangentDeviationDeg).toBeCloseTo(0, 6);
      expect(result.residuals.curvatureDifference).toBeCloseTo(0.1, 9);
    }
  });

  test('two arcs of one split circle are G2; a tighter arc is only G1', () => {
    // Upper semicircle centre origin r10 ending at (10,0) heading -y,
    // continued by the next quarter of the same circle: G2.
    const smooth = sketchContinuity({
      a: arc(-10, 0, 0, 10, 10, 0),
      b: arc(10, 0, 7.0710678118654755, -7.0710678118654755, 0, -10),
    });
    expect(smooth).toMatchObject({
      ok: true,
      continuity: 'G2',
      curvatureA: -0.1,
      curvatureB: -0.1,
      satisfied: { coincident: true, tangent: true, smooth: true, curvature: true },
    });
    // Same join and heading, radius 5: tangent holds, curvature does not.
    const kinkedCurvature = sketchContinuity({
      a: arc(-10, 0, 0, 10, 10, 0),
      b: arc(10, 0, 5, -5, 0, 0),
    });
    expect(kinkedCurvature).toMatchObject({
      ok: true,
      continuity: 'G1',
      curvatureB: -0.2,
      satisfied: { tangent: true, smooth: false, curvature: false },
    });
  });

  test('flipped entities still measure travel continuity across the join', () => {
    // Both entities stored end-at-join / reversed; join is a.start/b.end.
    const result = sketchContinuity({
      a: arc(10, 0, 0, 10, -10, 0),
      b: arc(-10, 0, 0, -10, 10, 0),
    });
    // a travels into its start (10,0) heading -y (reverse of stored
    // direction); b leaves its end (10,0) heading -y. Same circle: G2.
    expect(result).toMatchObject({
      ok: true,
      mode: 'endpoint',
      continuity: 'G2',
      join: { aEnd: 'start', bEnd: 'end', gap: 0 },
    });
  });

  test('a kink is G0, a separated join is disconnected, tolerances are parameters', () => {
    const kink = sketchContinuity({ a: line(0, 0, 10, 0), b: line(10, 0, 10, 10) });
    expect(kink).toMatchObject({
      ok: true,
      continuity: 'G0',
      tangentDeviationDeg: 90,
      satisfied: { coincident: true, tangent: false, curvature: true },
    });
    const separated = sketchContinuity({ a: line(0, 0, 10, 0), b: line(12, 0, 20, 0) });
    expect(separated).toMatchObject({
      ok: true,
      continuity: 'disconnected',
      join: { gap: 2 },
      satisfied: { coincident: false, tangent: true },
    });
    // A 2mm gap counts coincident only when the caller allows it.
    const allowed = sketchContinuity({
      a: line(0, 0, 10, 0),
      b: line(12, 0, 20, 0),
      gapTolerance: 2,
    });
    expect(allowed).toMatchObject({ ok: true, continuity: 'G2' });
  });

  test('curve-curve tangency: line-circle, external and internal circle-circle', () => {
    // Line y=5 grazes circle centre (5,0) r5.
    expect(sketchContinuity({ a: line(0, 5, 10, 5), b: circle(5, 0, 5) })).toMatchObject({
      ok: true,
      mode: 'curve-curve',
      classification: 'line-circle',
      tangentResidual: 0,
      satisfied: { tangent: true },
    });
    // Secant line through the centre: residual is -r, not tangent.
    expect(sketchContinuity({ a: line(0, 0, 10, 0), b: circle(5, 0, 5) })).toMatchObject({
      ok: true,
      tangentResidual: -5,
      satisfied: { tangent: false },
    });
    // Externally tangent circles r5 + r5, centres 10 apart.
    expect(sketchContinuity({ a: circle(0, 0, 5), b: circle(10, 0, 5) })).toMatchObject({
      ok: true,
      classification: 'external',
      centreDistance: 10,
      tangentResidual: 0,
      satisfied: { tangent: true, smooth: true, curvature: true },
    });
    // Internally tangent: r3 circle inside r10, centres 7 = 10 - 3 apart.
    expect(sketchContinuity({ a: circle(0, 0, 10), b: circle(7, 0, 3) })).toMatchObject({
      ok: true,
      classification: 'internal',
      tangentResidual: 0,
      satisfied: { tangent: true, smooth: false, curvature: false },
    });
    // Separate circles report the external gap as the residual.
    expect(sketchContinuity({ a: circle(0, 0, 5), b: circle(14, 0, 5) })).toMatchObject({
      ok: true,
      classification: 'external',
      tangentResidual: 4,
      satisfied: { tangent: false },
    });
  });

  test('degenerate geometry is refused by name', () => {
    expect(sketchContinuity({ a: line(1, 1, 1, 1), b: line(1, 1, 5, 1) })).toEqual({
      ok: false,
      reason: 'a: zero-length line has no tangent',
    });
    expect(sketchContinuity({ a: arc(0, 0, 5, 0, 10, 0), b: line(10, 0, 20, 0) })).toEqual({
      ok: false,
      reason: 'a: arc points are collinear, no circle fits',
    });
    expect(sketchContinuity({ a: circle(0, 0, 0), b: circle(5, 0, 5) })).toEqual({
      ok: false,
      reason: 'a: circle radius must be positive',
    });
    expect(sketchContinuity({ a: line(0, 0, Number.NaN, 0), b: line(0, 0, 1, 0) })).toEqual({
      ok: false,
      reason: 'a: line coordinates are not finite',
    });
  });
});
