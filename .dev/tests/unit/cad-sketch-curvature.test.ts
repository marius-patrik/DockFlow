import { describe, expect, test } from 'bun:test';
import {
  curvatureJoinReport,
  curvatureOf,
} from '../../../packages/client/src/lib/cad/sketch-curvature';

const arcEnd = {
  point: [5, 0] as [number, number],
  derivative: [0, 5] as [number, number],
  secondDerivative: [-5, 0] as [number, number],
};

describe('cad sketch smooth/curvature join (Fusion §3)', () => {
  test('signed curvature of a circular end is 1/radius, straight end is zero', () => {
    expect(curvatureOf(arcEnd)).toBeCloseTo(0.2, 12);
    expect(
      curvatureOf({ point: [0, 0], derivative: [3, 4], secondDerivative: [6, 8] }),
    ).toBeCloseTo(0, 12);
    // Bending the other way flips the sign.
    expect(
      curvatureOf({ point: [0, 0], derivative: [1, 0], secondDerivative: [0, -2] }),
    ).toBeCloseTo(-2, 12);
  });

  test('equal curvature at different parametric speeds is G2 smooth', () => {
    const report = curvatureJoinReport({
      left: arcEnd,
      right: { point: [5, 0], derivative: [0, 10], secondDerivative: [-20, 7] },
    });
    expect(report.continuity).toBe('g2');
    expect(report.smooth).toBe(true);
    expect(report.radiusLeft).toBe(5);
    expect(report.radiusRight).toBe(5);
    expect(report.curvatureDelta).toBe(0);
  });

  test('tangent-aligned but curvature-mismatched join is G1 with a correction', () => {
    const right = {
      point: [0, 0] as [number, number],
      derivative: [2, 0] as [number, number],
      secondDerivative: [3, 0.8] as [number, number],
    };
    const report = curvatureJoinReport({
      left: { point: [0, 0], derivative: [1, 0], secondDerivative: [0, 0] },
      right,
    });
    expect(report.continuity).toBe('g1');
    expect(report.smooth).toBe(false);
    expect(report.curvatureRight).toBeCloseTo(0.2, 9);
    expect(report.radiusLeft).toBeNull();
    // Correction keeps tangential acceleration (3) and zeroes curvature.
    expect(report.correctedRightSecondDerivative).toEqual([3, 0]);
    const fixed = curvatureJoinReport({
      left: { point: [0, 0], derivative: [1, 0], secondDerivative: [0, 0] },
      right: { ...right, secondDerivative: report.correctedRightSecondDerivative },
    });
    expect(fixed.continuity).toBe('g2');
  });

  test('corrected second derivative always reproduces the left curvature', () => {
    const lefts = [
      {
        point: [0, 0] as [number, number],
        derivative: [1, 1] as [number, number],
        secondDerivative: [0, 2] as [number, number],
      },
      arcEnd,
      {
        point: [1, 2] as [number, number],
        derivative: [-2, 0] as [number, number],
        secondDerivative: [1, -3] as [number, number],
      },
    ];
    for (const left of lefts) {
      const right = {
        point: left.point,
        derivative: left.derivative,
        secondDerivative: [4, -1] as [number, number],
      };
      const report = curvatureJoinReport({ left, right });
      const correctedCurvature = curvatureOf({
        ...right,
        secondDerivative: report.correctedRightSecondDerivative,
      });
      expect(correctedCurvature).toBeCloseTo(curvatureOf(left), 8);
    }
  });

  test('gap is disconnected, angle break and cusp are G0', () => {
    const apart = curvatureJoinReport({
      left: arcEnd,
      right: { ...arcEnd, point: [6, 0] },
    });
    expect(apart.continuity).toBe('disconnected');
    expect(apart.positionGap).toBe(1);

    const kink = curvatureJoinReport({
      left: { point: [0, 0], derivative: [1, 0], secondDerivative: [0, 0] },
      right: { point: [0, 0], derivative: [1, 1], secondDerivative: [0, 0] },
    });
    expect(kink.continuity).toBe('g0');
    expect(kink.tangentAngleDeg).toBeCloseTo(45, 9);

    const cusp = curvatureJoinReport({
      left: { point: [0, 0], derivative: [1, 0], secondDerivative: [0, 0] },
      right: { point: [0, 0], derivative: [-1, 0], secondDerivative: [0, 0] },
    });
    expect(cusp.continuity).toBe('g0');
    expect(cusp.diagnostics.join(' ')).toContain('cusp');
  });

  test('relative curvature tolerance admits a 0.05% mismatch, rejects 1%', () => {
    const mk = (scale: number) => ({
      point: [5, 0] as [number, number],
      derivative: [0, 5] as [number, number],
      secondDerivative: [-5 * scale, 0] as [number, number],
    });
    expect(curvatureJoinReport({ left: arcEnd, right: mk(1.0005) }).continuity).toBe('g2');
    expect(curvatureJoinReport({ left: arcEnd, right: mk(1.01) }).continuity).toBe('g1');
  });

  test('degenerate or non-finite ends fail closed by name', () => {
    expect(() =>
      curvatureJoinReport({
        left: { point: [0, 0], derivative: [0, 0], secondDerivative: [0, 0] },
        right: arcEnd,
      }),
    ).toThrow('left derivative must be non-zero');
    expect(() =>
      curvatureOf({ point: [0, 0], derivative: [Number.NaN, 0], secondDerivative: [0, 0] }),
    ).toThrow('must be finite');
    expect(() =>
      curvatureJoinReport({ left: arcEnd, right: arcEnd, angleToleranceDeg: -1 }),
    ).toThrow('angleToleranceDeg');
  });
});
