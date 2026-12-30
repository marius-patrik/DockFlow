import { describe, expect, test } from 'bun:test';
import {
  type CadFlangeDescriptor,
  flangePatternCatalogue,
  resolveFlangePattern,
} from '../../../packages/client/src/lib/cad/flange-pattern';

const flange: CadFlangeDescriptor = {
  id: 'lip',
  edgeStart: [0, 0, 0],
  edgeEnd: [40, 0, 0],
  outward: [0, 1, 0],
  bendAngleDeg: 90,
  bendRadiusMm: 2,
  flangeLengthMm: 15,
  thicknessMm: 1.5,
  relief: { shape: 'rectangular', widthMm: 3, depthMm: 4, side: 'left' },
};

describe('cad flange-only mirror/pattern (row 39)', () => {
  test('catalogue names operations and the relief-side flip', () => {
    const catalogue = flangePatternCatalogue();
    expect(catalogue.operations).toEqual(['mirror', 'rectangular', 'circular']);
    expect(catalogue.mirrorFlipsReliefSide).toBe(true);
  });

  test('mirror reflects bend line and leg, flips relief side, keeps allowance', () => {
    const result = resolveFlangePattern({
      flanges: [flange],
      operation: { kind: 'mirror', planePoint: [0, 0, 0], planeNormal: [0, 1, 0] },
    });
    expect(result.ok).toBe(true);
    expect(result.placedCount).toBe(2);
    const [original, mirrored] = result.instances;
    expect(original?.mirrored).toBe(false);
    expect(original?.legDirection).toEqual([0, 0, 1]);
    expect(original?.tipStart).toEqual([0, 0, 15]);
    expect(mirrored?.mirrored).toBe(true);
    expect(mirrored?.outward).toEqual([0, -1, 0]);
    expect(mirrored?.legDirection).toEqual([0, 0, 1]);
    expect(mirrored?.relief?.side).toBe('right');
    // 90deg bend, r=2, k=0.44, t=1.5 -> (pi/2)*(2+0.66)
    expect(mirrored?.bendAllowanceMm).toBeCloseTo((Math.PI / 2) * 2.66, 5);
    expect(mirrored?.developedLengthMm).toBeCloseTo(15 + (Math.PI / 2) * 2.66, 5);
  });

  test('mirror without original yields only the mirrored copy', () => {
    const result = resolveFlangePattern({
      flanges: [flange],
      operation: {
        kind: 'mirror',
        planePoint: [50, 0, 0],
        planeNormal: [1, 0, 0],
        includeOriginal: false,
      },
      suppressedInstances: [0],
    });
    expect(result.ok).toBe(true);
    expect(result.instances).toHaveLength(1);
    expect(result.instances[0]?.edgeStart).toEqual([100, 0, 0]);
    expect(result.instances[0]?.edgeEnd).toEqual([60, 0, 0]);
    expect(result.placedCount).toBe(0);
  });

  test('rectangular two-direction extent/spacing with suppression', () => {
    const result = resolveFlangePattern({
      flanges: [flange],
      operation: {
        kind: 'rectangular',
        direction: [1, 0, 0],
        count: 3,
        extentMm: 100,
        secondDirection: [0, 0, 1],
        secondCount: 2,
        secondSpacingMm: 20,
      },
      suppressedInstances: [4],
    });
    expect(result.ok).toBe(true);
    expect(result.instances).toHaveLength(6);
    expect(result.instances[1]?.edgeStart).toEqual([50, 0, 0]);
    expect(result.instances[3]?.edgeStart).toEqual([0, 0, 20]);
    expect(result.instances[4]?.suppressed).toBe(true);
    expect(result.placedCount).toBe(5);
    expect(result.instances.every((i) => i.legDirection[2] === 1)).toBe(true);
  });

  test('circular full turn steps total/count, partial arc steps total/(count-1)', () => {
    const full = resolveFlangePattern({
      flanges: [{ ...flange, edgeStart: [10, 0, 0], edgeEnd: [10, 40, 0], outward: [1, 0, 0] }],
      operation: { kind: 'circular', axisPoint: [0, 0, 0], axisDirection: [0, 0, 1], count: 4 },
    });
    expect(full.ok).toBe(true);
    expect(full.instances[1]?.edgeStart).toEqual([0, 10, 0]);
    expect(full.instances[2]?.edgeStart).toEqual([-10, 0, 0]);
    const partial = resolveFlangePattern({
      flanges: [flange],
      operation: {
        kind: 'circular',
        axisPoint: [0, 0, 0],
        axisDirection: [0, 0, 2],
        count: 3,
        totalAngleDeg: 90,
      },
    });
    expect(partial.instances[2]?.edgeEnd).toEqual([0, 40, 0]);
  });

  test('multiple flanges pattern together, copy-major order', () => {
    const result = resolveFlangePattern({
      flanges: [flange, { ...flange, id: 'tab', edgeStart: [0, 50, 0], edgeEnd: [20, 50, 0] }],
      operation: { kind: 'rectangular', direction: [0, 0, 1], count: 2, spacingMm: 30 },
    });
    expect(result.instances.map((i) => i.sourceId)).toEqual(['lip', 'tab', 'lip', 'tab']);
    expect(result.instances[3]?.edgeStart).toEqual([0, 50, 30]);
  });

  test('refusals are named and fail closed', () => {
    const cases: Array<[string, Parameters<typeof resolveFlangePattern>[0]]> = [
      [
        'duplicate',
        {
          flanges: [flange, flange],
          operation: { kind: 'mirror', planePoint: [0, 0, 0], planeNormal: [1, 0, 0] },
        },
      ],
      [
        'zero length',
        {
          flanges: [{ ...flange, edgeEnd: [0, 0, 0] }],
          operation: { kind: 'mirror', planePoint: [0, 0, 0], planeNormal: [1, 0, 0] },
        },
      ],
      [
        'parallel',
        {
          flanges: [{ ...flange, outward: [1, 0, 0] }],
          operation: { kind: 'mirror', planePoint: [0, 0, 0], planeNormal: [1, 0, 0] },
        },
      ],
      [
        'bendAngleDeg',
        {
          flanges: [{ ...flange, bendAngleDeg: 0 }],
          operation: { kind: 'mirror', planePoint: [0, 0, 0], planeNormal: [1, 0, 0] },
        },
      ],
      [
        'relief width',
        {
          flanges: [{ ...flange, relief: { shape: 'tear', widthMm: 40, depthMm: 2 } }],
          operation: { kind: 'mirror', planePoint: [0, 0, 0], planeNormal: [1, 0, 0] },
        },
      ],
      [
        'exactly one',
        {
          flanges: [flange],
          operation: {
            kind: 'rectangular',
            direction: [1, 0, 0],
            count: 3,
            spacingMm: 10,
            extentMm: 20,
          },
        },
      ],
      [
        'parallel',
        {
          flanges: [flange],
          operation: {
            kind: 'rectangular',
            direction: [1, 0, 0],
            count: 2,
            spacingMm: 10,
            secondDirection: [2, 0, 0],
            secondCount: 2,
            secondSpacingMm: 5,
          },
        },
      ],
      [
        'totalAngleDeg',
        {
          flanges: [flange],
          operation: {
            kind: 'circular',
            axisPoint: [0, 0, 0],
            axisDirection: [0, 0, 1],
            count: 4,
            totalAngleDeg: 720,
          },
        },
      ],
      [
        'out of range',
        {
          flanges: [flange],
          operation: { kind: 'rectangular', direction: [1, 0, 0], count: 2, spacingMm: 10 },
          suppressedInstances: [9],
        },
      ],
    ];
    for (const [needle, input] of cases) {
      const result = resolveFlangePattern(input);
      expect(result.ok).toBe(false);
      expect(result.instances).toEqual([]);
      expect(result.refusals.join(' ')).toContain(needle);
    }
  });

  test('original cannot be suppressed; missing thickness warns', () => {
    const { thicknessMm: _thickness, ...noThickness } = flange;
    const result = resolveFlangePattern({
      flanges: [noThickness],
      operation: { kind: 'rectangular', direction: [1, 0, 0], count: 2, spacingMm: 10 },
      suppressedInstances: [0],
    });
    expect(result.ok).toBe(true);
    expect(result.instances[0]?.suppressed).toBe(false);
    expect(result.warnings.join(' ')).toContain('cannot be suppressed');
    expect(result.warnings.join(' ')).toContain('thicknessMm absent');
    expect(result.instances[0]?.bendAllowanceMm).toBeCloseTo(Math.PI, 5);
  });
});
