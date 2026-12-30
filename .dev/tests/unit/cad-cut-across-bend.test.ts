import { describe, expect, test } from 'bun:test';
import {
  buildBendChain,
  type CadBendChainElement,
  cutAcrossBend,
  foldFlatPoint,
} from '../../../packages/client/src/lib/cad/cut-across-bend';
import { bendAllowance } from '../../../packages/client/src/lib/cad/sheet-metal';

// Leg 40, 90° up bend (r=2, t=2, K=0.44 → neutral radius 2.88), leg 20.
const allowance = bendAllowance(90, 2, 2, 0.44);
const tray: CadBendChainElement[] = [
  { kind: 'leg', length: 40 },
  { kind: 'bend', angleDeg: 90, bendRadius: 2, thickness: 2, kFactor: 0.44, direction: 'up' },
  { kind: 'leg', length: 20 },
];

describe('bend chain', () => {
  test('developed length is legs plus neutral-axis allowance', () => {
    const chain = buildBendChain(tray);
    expect(chain.developedLength).toBeCloseTo(60 + allowance, 10);
    expect(chain.zones[1]?.sStart).toBe(40);
    expect(chain.zones[1]?.sEnd).toBeCloseTo(40 + allowance, 10);
  });

  test('folded end stands vertical after a 90 degree up bend', () => {
    const chain = buildBendChain(tray);
    expect(chain.end.heading).toBeCloseTo(Math.PI / 2, 10);
    expect(chain.end.x).toBeCloseTo(40 + 2.88, 10);
    expect(chain.end.z).toBeCloseTo(2.88 + 20, 10);
  });

  test('down bend folds below the base plane', () => {
    const chain = buildBendChain([
      { kind: 'leg', length: 10 },
      { kind: 'bend', angleDeg: 90, bendRadius: 2, thickness: 2, kFactor: 0.44, direction: 'down' },
      { kind: 'leg', length: 10 },
    ]);
    expect(chain.end.heading).toBeCloseTo(-Math.PI / 2, 10);
    expect(chain.end.z).toBeCloseTo(-2.88 - 10, 10);
  });

  test('invalid bends refuse by name', () => {
    expect(() =>
      buildBendChain([
        { kind: 'bend', angleDeg: 0, bendRadius: 2, thickness: 2, kFactor: 0.44, direction: 'up' },
      ]),
    ).toThrow('angle must be in (0, 180]');
    expect(() =>
      buildBendChain([
        { kind: 'bend', angleDeg: 90, bendRadius: 2, thickness: 2, kFactor: 1.5, direction: 'up' },
      ]),
    ).toThrow('K-factor must be in [0, 1]');
    expect(() => buildBendChain([{ kind: 'leg', length: 0 }])).toThrow('must be positive');
    expect(() => buildBendChain([])).toThrow('at least one element');
  });
});

describe('foldFlatPoint', () => {
  test('leg points stay in the base plane with +z normal', () => {
    const chain = buildBendChain(tray);
    const folded = foldFlatPoint(chain, 25, 7);
    expect(folded.point).toEqual([25, 7, 0]);
    expect(folded.normal).toEqual([0, 0, 1]);
    expect(folded.zoneKind).toBe('leg');
  });

  test('mid-bend point sits at 45 degrees on the neutral radius', () => {
    const chain = buildBendChain(tray);
    const folded = foldFlatPoint(chain, 40 + allowance / 2, 0);
    expect(folded.zoneKind).toBe('bend');
    // Centre (40, 2.88); radial direction at 45° is (sin45, -cos45).
    expect(folded.point[0]).toBeCloseTo(40 + 2.88 * Math.SQRT1_2, 10);
    expect(folded.point[2]).toBeCloseTo(2.88 - 2.88 * Math.SQRT1_2, 10);
    expect(Math.hypot(...folded.normal)).toBeCloseTo(1, 10);
  });

  test('points past the tangent land on the vertical flange', () => {
    const chain = buildBendChain(tray);
    const folded = foldFlatPoint(chain, 40 + allowance + 10, 3);
    expect(folded.point[0]).toBeCloseTo(42.88, 10);
    expect(folded.point[1]).toBe(3);
    expect(folded.point[2]).toBeCloseTo(12.88, 10);
    expect(folded.normal[0]).toBeCloseTo(-1, 10);
  });

  test('s outside the development refuses', () => {
    const chain = buildBendChain(tray);
    expect(() => foldFlatPoint(chain, 1000, 0)).toThrow('outside the developed length');
    expect(() => foldFlatPoint(chain, -1, 0)).toThrow('outside the developed length');
  });
});

describe('cutAcrossBend', () => {
  test('a slot crossing the bend subdivides at tangent lines and wraps the radius', () => {
    const result = cutAcrossBend({
      elements: tray,
      // s 35..50 crosses leg, whole bend zone, and flange leg.
      polygon: [
        [35, 10],
        [50, 10],
        [50, 20],
        [35, 20],
      ],
      axisLength: 60,
    });
    expect(result.crossedBends).toEqual([1]);
    expect(result.flatArea).toBeCloseTo(150, 10);
    // Boundary has vertices exactly on both tangent lines.
    const sOnBoundary = result.boundary.map((vertex) => vertex.point);
    expect(sOnBoundary.some(([x, , z]) => Math.abs(x - 40) < 1e-9 && Math.abs(z) < 1e-9)).toBe(
      true,
    );
    expect(
      sOnBoundary.some(([x, , z]) => Math.abs(x - 42.88) < 1e-9 && Math.abs(z - 2.88) < 1e-9),
    ).toBe(true);
    // Every boundary vertex lies on the neutral surface: leg plane,
    // bend cylinder (centre x=40, z=2.88, radius 2.88), or flange plane.
    for (const vertex of result.boundary) {
      const [x, , z] = vertex.point;
      const onLeg = Math.abs(z) < 1e-9 && x <= 40 + 1e-9;
      const onBend = Math.abs(Math.hypot(x - 40, z - 2.88) - 2.88) < 1e-9;
      const onFlange = Math.abs(x - 42.88) < 1e-9 && z >= 2.88 - 1e-9;
      expect(onLeg || onBend || onFlange).toBe(true);
    }
    // Neutral-axis development preserves area and (nearly) perimeter.
    expect(result.foldedArea).toBeCloseTo(result.flatArea, 0);
    expect(result.foldedPerimeter).toBeLessThanOrEqual(result.flatPerimeter + 1e-9);
    expect(result.foldedPerimeter).toBeGreaterThan(result.flatPerimeter * 0.99);
    expect(result.warnings).toEqual([]);
    // Bend-zone area is allowance × slot width; outer face stretches
    // by (r+t)/(r+K·t) = 4/2.88, inner face compresses by 2/2.88.
    const bendArea = allowance * 10;
    expect(result.zoneAreas.find((entry) => entry.zoneKind === 'bend')?.area).toBeCloseTo(
      bendArea,
      10,
    );
    expect(result.outerFaceArea).toBeCloseTo(150 - bendArea + (bendArea * 4) / 2.88, 10);
    expect(result.innerFaceArea).toBeCloseTo(150 - bendArea + (bendArea * 2) / 2.88, 10);
    const kinds = new Set(result.segments.map((segment) => segment.zoneKind));
    expect(kinds).toEqual(new Set(['leg', 'bend']));
  });

  test('a cut wholly inside the bend warns about distortion', () => {
    const result = cutAcrossBend({
      elements: tray,
      polygon: [
        [41, 10],
        [43, 10],
        [43, 16],
        [41, 16],
      ],
    });
    expect(result.crossedBends).toEqual([1]);
    expect(result.warnings.some((warning) => warning.includes('wholly inside bend 1'))).toBe(true);
    expect(result.warnings.some((warning) => warning.includes('tangent line'))).toBe(true);
  });

  test('a leg-only cut crosses no bend and stays planar', () => {
    const result = cutAcrossBend({
      elements: tray,
      polygon: [
        [5, 5],
        [15, 5],
        [15, 15],
        [5, 15],
      ],
    });
    expect(result.crossedBends).toEqual([]);
    expect(result.boundary).toHaveLength(4);
    expect(result.foldedArea).toBeCloseTo(100, 10);
    expect(result.warnings).toEqual([]);
  });

  test('two bends (Z profile) both register as crossed', () => {
    const zProfile: CadBendChainElement[] = [
      { kind: 'leg', length: 20 },
      { kind: 'bend', angleDeg: 90, bendRadius: 2, thickness: 2, kFactor: 0.44, direction: 'up' },
      { kind: 'leg', length: 15 },
      { kind: 'bend', angleDeg: 90, bendRadius: 2, thickness: 2, kFactor: 0.44, direction: 'down' },
      { kind: 'leg', length: 20 },
    ];
    const chain = buildBendChain(zProfile);
    expect(chain.end.heading).toBeCloseTo(0, 10);
    const result = cutAcrossBend({
      elements: zProfile,
      polygon: [
        [10, 0],
        [chain.developedLength - 10, 0],
        [chain.developedLength - 10, 8],
        [10, 8],
      ],
    });
    expect(result.crossedBends).toEqual([1, 3]);
  });

  test('invalid cuts refuse by name', () => {
    expect(() =>
      cutAcrossBend({
        elements: tray,
        polygon: [
          [0, 0],
          [1000, 0],
          [1000, 5],
          [0, 5],
        ],
      }),
    ).toThrow('outside the developed length');
    expect(() =>
      cutAcrossBend({
        elements: tray,
        polygon: [
          [5, 5],
          [15, 15],
          [15, 5],
          [5, 15],
        ],
      }),
    ).toThrow('self-intersects');
    expect(() =>
      cutAcrossBend({
        elements: tray,
        polygon: [
          [5, 5],
          [15, 5],
          [25, 5],
        ],
      }),
    ).toThrow('zero area');
    expect(() =>
      cutAcrossBend({
        elements: tray,
        polygon: [
          [5, 5],
          [15, 5],
          [15, 70],
          [5, 70],
        ],
        axisLength: 60,
      }),
    ).toThrow('outside the sheet width');
  });
});
