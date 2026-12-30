import { describe, expect, test } from 'bun:test';
import {
  type DeleteFaceHealInput,
  deleteFaceHealCatalogue,
  resolveDeleteFaceHeal,
} from '../../../packages/client/src/lib/cad/delete-face-heal';

const boxTop: DeleteFaceHealInput = {
  faceKind: 'planar',
  boundary: [
    [0, 0, 10],
    [10, 0, 10],
    [10, 10, 10],
    [0, 10, 10],
  ],
  neighbours: [
    { id: 'south', kind: 'planar', plane: { point: [0, 0, 10], normal: [0, -1, 0] } },
    { id: 'east', kind: 'planar', plane: { point: [10, 0, 10], normal: [1, 0, 0] } },
    { id: 'north', kind: 'planar', plane: { point: [0, 10, 10], normal: [0, 1, 0] } },
    { id: 'west', kind: 'planar', plane: { point: [0, 0, 10], normal: [-1, 0, 0] } },
  ],
};

const chamfer: DeleteFaceHealInput = {
  faceKind: 'planar',
  boundary: [
    [2, 0, 0],
    [0, 2, 0],
    [0, 0, 2],
  ],
  neighbours: [
    { id: 'bottom', kind: 'planar', plane: { point: [0, 0, 0], normal: [0, 0, -1] } },
    { id: 'west', kind: 'planar', plane: { point: [0, 0, 0], normal: [-1, 0, 0] } },
    { id: 'south', kind: 'planar', plane: { point: [0, 0, 0], normal: [0, -1, 0] } },
  ],
};

describe('cad delete-face heal engine (row 39)', () => {
  test('catalogue lists modes, strategies and caps', () => {
    const catalogue = deleteFaceHealCatalogue();
    expect(catalogue.modes).toEqual(['auto', 'extend', 'patch']);
    expect(catalogue.strategies).toEqual(['extend', 'patch']);
    expect(catalogue.maxBoundaryPoints).toBe(256);
  });

  test('extend restores the sharp corner under a chamfer triangle', () => {
    const r = resolveDeleteFaceHeal(chamfer);
    expect(r.ok).toBe(true);
    expect(r.strategy).toBe('extend');
    expect(r.healedLoop).toEqual([[0, 0, 0]]);
    expect(r.healedArea).toBe(0);
    expect(r.removedArea).toBeCloseTo(3.464102, 5);
    expect(r.areaDelta).toBeCloseTo(-3.464102, 5);
    expect(r.extensionDistances.map((entry) => entry.neighbourId)).toEqual([
      'bottom',
      'west',
      'south',
    ]);
    expect(r.extensionDistances.every((entry) => entry.distance > 0)).toBe(true);
    expect(r.refusals).toEqual([]);
  });

  test('extend closes an asymmetric frustum top with a smaller loop', () => {
    const r = resolveDeleteFaceHeal({
      faceKind: 'planar',
      boundary: [
        [5, 5, 10],
        [-5, 5, 10],
        [-5, -5, 10],
        [5, -5, 10],
      ],
      // Distinct inward slopes per side, so the four neighbour planes do
      // not concur at a single apex (that case refuses as degenerate).
      neighbours: [
        { id: 'north', kind: 'planar', plane: { point: [0, 5, 10], normal: [0, 1, 0.5] } },
        { id: 'west', kind: 'planar', plane: { point: [-5, 0, 10], normal: [-1, 0, 0.4] } },
        { id: 'south', kind: 'planar', plane: { point: [0, -5, 10], normal: [0, -1, 0.2] } },
        { id: 'east', kind: 'planar', plane: { point: [5, 0, 10], normal: [1, 0, 0.1] } },
      ],
      mode: 'extend',
    });
    expect(r.ok).toBe(true);
    expect(r.strategy).toBe('extend');
    expect(r.healedLoop).toHaveLength(4);
    expect(r.removedArea).toBe(100);
    expect(r.healedArea).toBeGreaterThan(0);
    expect(r.healedArea).toBeLessThan(100);
    expect(r.extensionDistances).toHaveLength(4);
  });

  test('auto falls back to patch when neighbour planes are parallel (box top)', () => {
    const r = resolveDeleteFaceHeal(boxTop);
    expect(r.ok).toBe(true);
    expect(r.strategy).toBe('patch');
    expect(r.warnings).toContain('extend-unavailable:extend-planes-parallel');
    expect(r.patch).toEqual({ triangles: 4, faceted: false });
    expect(r.healedArea).toBe(100);
    expect(r.areaDelta).toBe(0);
    expect(r.loopPlanarityDeviation).toBe(0);
  });

  test('extend mode refuses the box top by name instead of patching', () => {
    const r = resolveDeleteFaceHeal({ ...boxTop, mode: 'extend' });
    expect(r.ok).toBe(false);
    expect(r.strategy).toBeNull();
    expect(r.refusals).toContain('extend-planes-parallel');
  });

  test('patch g1 reports tangent deviation per planar neighbour', () => {
    const r = resolveDeleteFaceHeal({ ...boxTop, mode: 'patch', continuity: 'g1' });
    expect(r.ok).toBe(true);
    expect(r.tangentDeviations).toHaveLength(4);
    expect(r.tangentDeviations.every((entry) => entry.angleDeg === 90)).toBe(true);
  });

  test('cylindrical neighbour forces patch and g1 is unverifiable there', () => {
    const r = resolveDeleteFaceHeal({
      ...boxTop,
      continuity: 'g1',
      neighbours: boxTop.neighbours.map((neighbour, i) =>
        i === 0 ? { id: neighbour.id, kind: 'cylindrical' as const } : neighbour,
      ),
    });
    expect(r.ok).toBe(true);
    expect(r.strategy).toBe('patch');
    expect(r.warnings).toContain('extend-unavailable:extend-needs-planar-neighbours');
    expect(r.warnings).toContain('patch-g1-unverifiable-for-non-planar-neighbour');
    expect(r.tangentDeviations[0]?.angleDeg).toBeNull();
  });

  test('non-planar loop patches faceted with a warning', () => {
    const r = resolveDeleteFaceHeal({
      faceKind: 'freeform',
      boundary: [
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 5],
        [0, 10, 0],
      ],
      neighbours: ['a', 'b', 'c', 'd'].map((id) => ({ id, kind: 'freeform' as const })),
      mode: 'patch',
    });
    expect(r.ok).toBe(true);
    expect(r.patch?.faceted).toBe(true);
    expect(r.warnings).toContain('patch-faceted-non-planar-loop');
    expect(r.loopPlanarityDeviation).toBeGreaterThan(0);
    expect(r.healedArea).toBeGreaterThan(r.removedArea);
  });

  test('extend vertex beyond the extension bound refuses', () => {
    const r = resolveDeleteFaceHeal({ ...chamfer, mode: 'extend', maxExtensionFactor: 0.01 });
    expect(r.ok).toBe(false);
    expect(r.refusals).toContain('extend-vertex-too-far');
  });

  test('gap span beyond maxGap refuses before choosing a strategy', () => {
    const r = resolveDeleteFaceHeal({ ...boxTop, maxGap: 5 });
    expect(r.ok).toBe(false);
    expect(r.refusals).toContain('max-gap-exceeded');
    expect(r.gapSpan).toBeCloseTo(14.142136, 5);
  });

  test('junk input refuses by name', () => {
    expect(
      resolveDeleteFaceHeal({ faceKind: 'planar', boundary: [[0, 0, 0]], neighbours: [] }).refusals,
    ).toContain('boundary-too-few-points');
    expect(
      resolveDeleteFaceHeal({
        ...boxTop,
        boundary: [
          [0, 0, 10],
          [0, 0, 10],
          [10, 10, 10],
          [0, 10, 10],
        ],
      }).refusals,
    ).toContain('boundary-duplicate-consecutive-point');
    expect(
      resolveDeleteFaceHeal({ ...boxTop, neighbours: boxTop.neighbours.slice(0, 3) }).refusals,
    ).toContain('neighbour-count-mismatch');
    expect(
      resolveDeleteFaceHeal({
        ...boxTop,
        neighbours: boxTop.neighbours.map((neighbour) => ({ ...neighbour, id: 'same' })),
      }).refusals,
    ).toContain('neighbour-duplicate-id');
    expect(
      resolveDeleteFaceHeal({
        faceKind: 'planar',
        boundary: [
          [0, 0, 0],
          [1, 0, 0],
          [2, 0, 0],
        ],
        neighbours: ['a', 'b', 'c'].map((id) => ({ id, kind: 'planar' as const })),
      }).refusals,
    ).toContain('degenerate-loop-area');
    expect(
      resolveDeleteFaceHeal({
        ...boxTop,
        boundary: [[Number.NaN, 0, 10], ...boxTop.boundary.slice(1)],
      }).refusals,
    ).toContain('boundary-non-finite-point');
  });
});
