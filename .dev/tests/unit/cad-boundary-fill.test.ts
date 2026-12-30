import { describe, expect, test } from 'bun:test';
import {
  type BoundaryPlaneInput,
  boundaryFillCatalogue,
  classifyBoundaryFillPoint,
  resolveBoundaryFill,
  resolveBoundaryFillCells,
} from '../../../packages/client/src/lib/cad/boundary-fill';

/** Axis-aligned box [0,w]×[0,h]×[0,d] as outward-normal boundary planes. */
function box(w: number, h: number, d: number, at: [number, number, number] = [0, 0, 0]) {
  const [x, y, z] = at;
  const planes: BoundaryPlaneInput[] = [
    { id: 'xmin', point: [x, y, z], normal: [-1, 0, 0] },
    { id: 'xmax', point: [x + w, y, z], normal: [1, 0, 0] },
    { id: 'ymin', point: [x, y, z], normal: [0, -1, 0] },
    { id: 'ymax', point: [x, y + h, z], normal: [0, 1, 0] },
    { id: 'zmin', point: [x, y, z], normal: [0, 0, -1] },
    { id: 'zmax', point: [x, y, z + d], normal: [0, 0, 1] },
  ];
  return planes;
}

describe('cad boundary fill', () => {
  test('box cell: exact volume, area, centroid, faces, bounds', () => {
    const result = resolveBoundaryFill({ boundaries: box(10, 20, 30) });
    expect(result.enclosed).toBe(true);
    expect(result.volumeMm3).toBeCloseTo(6000, 6);
    expect(result.surfaceAreaMm2).toBeCloseTo(2200, 6);
    expect(result.centroid?.[0]).toBeCloseTo(5, 6);
    expect(result.centroid?.[1]).toBeCloseTo(10, 6);
    expect(result.centroid?.[2]).toBeCloseTo(15, 6);
    expect(result.vertices).toHaveLength(8);
    expect(result.faces).toHaveLength(6);
    expect(result.bounds).toEqual({ min: [0, 0, 0], max: [10, 20, 30] });
    expect(result.redundantBoundaryIds).toEqual([]);
    // Face polygons wind counter-clockwise seen from outside.
    for (const face of result.faces) expect(face.areaMm2).toBeGreaterThan(0);
  });

  test('tetrahedron from four planes (offset form + inside-positive side)', () => {
    const result = resolveBoundaryFill({
      boundaries: [
        { id: 'x', normal: [1, 0, 0], offset: 0, side: 'inside-positive' },
        { id: 'y', normal: [0, -1, 0], offset: 0 },
        { id: 'z', normal: [0, 0, -1], offset: 0 },
        { id: 'slant', normal: [1, 1, 1], offset: 6 },
      ],
    });
    expect(result.enclosed).toBe(true);
    // Legs of length 6 along each axis: V = 6³/6.
    expect(result.volumeMm3).toBeCloseTo(36, 6);
    expect(result.vertices).toHaveLength(4);
    expect(result.centroid?.[0]).toBeCloseTo(1.5, 6);
  });

  test('open box is unbounded, contradictory planes are empty, junk is named', () => {
    const open = resolveBoundaryFill({ boundaries: box(10, 10, 10).slice(0, 5) });
    expect(open.enclosed).toBe(false);
    expect(open.volumeMm3).toBeNull();
    expect(open.diagnostics.map((d) => d.code)).toContain('unbounded');

    const contradictory = resolveBoundaryFill({
      boundaries: [...box(10, 10, 10), { id: 'impossible', point: [15, 0, 0], normal: [-1, 0, 0] }],
    });
    expect(contradictory.enclosed).toBe(false);
    expect(contradictory.diagnostics.map((d) => d.code)).toContain('empty');

    const junk = resolveBoundaryFill({
      boundaries: [
        { id: 'no-normal', normal: [0, 0, 0], point: [0, 0, 0] },
        { id: 'no-point', normal: [1, 0, 0] },
      ],
    });
    expect(junk.enclosed).toBe(false);
    expect(junk.diagnostics.filter((d) => d.code === 'invalid-boundary')).toHaveLength(2);
    expect(junk.diagnostics.map((d) => d.code)).toContain('too-few-boundaries');
  });

  test('duplicate and redundant boundaries are diagnosed, volume unchanged', () => {
    const result = resolveBoundaryFill({
      boundaries: [
        ...box(10, 10, 10),
        { id: 'xmax-again', point: [10, 0, 0], normal: [2, 0, 0] },
        { id: 'far-diagonal', point: [100, 100, 100], normal: [1, 1, 1] },
      ],
    });
    expect(result.volumeMm3).toBeCloseTo(1000, 6);
    expect(result.diagnostics.map((d) => d.code)).toContain('duplicate-boundary');
    expect(result.redundantBoundaryIds).toEqual(['far-diagonal']);
  });

  test('a cutting plane replaces a corner (chamfered cell)', () => {
    const result = resolveBoundaryFill({
      boundaries: [
        ...box(10, 10, 10),
        // x + y <= 15 cuts the vertical edge at (10,10).
        { id: 'cut', normal: [1, 1, 0], offset: 15 },
      ],
    });
    expect(result.enclosed).toBe(true);
    // Removed triangular prism: legs 5×5, height 10.
    expect(result.volumeMm3).toBeCloseTo(1000 - 125, 6);
    expect(result.faces).toHaveLength(7);
  });

  test('enclosed void is subtracted; outside and crossing voids are not', () => {
    const hollow = resolveBoundaryFill({
      boundaries: box(10, 10, 10),
      voids: [box(4, 4, 4, [3, 3, 3])],
    });
    expect(hollow.volumeMm3).toBeCloseTo(1000 - 64, 6);
    expect(hollow.voidVolumeMm3).toBeCloseTo(64, 6);
    expect(hollow.surfaceAreaMm2).toBeCloseTo(600 + 96, 6);
    expect(hollow.centroid?.[0]).toBeCloseTo(5, 6);

    const outside = resolveBoundaryFill({
      boundaries: box(10, 10, 10),
      voids: [box(4, 4, 4, [20, 20, 20])],
    });
    expect(outside.volumeMm3).toBeCloseTo(1000, 6);
    expect(outside.diagnostics.map((d) => d.code)).toContain('void-outside');

    const crossing = resolveBoundaryFill({
      boundaries: box(10, 10, 10),
      voids: [box(4, 4, 4, [8, 3, 3])],
    });
    expect(crossing.volumeMm3).toBeCloseTo(1000, 6);
    expect(crossing.diagnostics.map((d) => d.code)).toContain('void-partial-overlap');
  });

  test('cell selection sums only selected enclosed cells and names overlaps', () => {
    const result = resolveBoundaryFillCells([
      { id: 'a', boundaries: box(10, 10, 10) },
      { id: 'b', boundaries: box(10, 10, 10, [20, 0, 0]), selected: false },
      { id: 'open', boundaries: box(10, 10, 10).slice(0, 5) },
    ]);
    expect(result.filledVolumeMm3).toBeCloseTo(1000, 6);
    expect(result.filledCellIds).toEqual(['a']);
    expect(result.diagnostics).toEqual([]);

    const overlapping = resolveBoundaryFillCells([
      { id: 'a', boundaries: box(10, 10, 10) },
      { id: 'b', boundaries: box(10, 10, 10, [5, 0, 0]) },
    ]);
    expect(overlapping.diagnostics.map((d) => d.code)).toContain('cells-overlap');
  });

  test('point classification reports signed clearance and nearest boundary', () => {
    const boundaries = box(10, 20, 30);
    expect(classifyBoundaryFillPoint(boundaries, [5, 10, 15])).toEqual({
      state: 'inside',
      clearanceMm: 5,
      nearestBoundaryId: 'xmin',
    });
    expect(classifyBoundaryFillPoint(boundaries, [10, 10, 15]).state).toBe('on-boundary');
    const outside = classifyBoundaryFillPoint(boundaries, [13, 10, 15]);
    expect(outside.state).toBe('outside');
    expect(outside.clearanceMm).toBeCloseTo(-3, 9);
    expect(classifyBoundaryFillPoint([], [0, 0, 0]).state).toBe('invalid');
  });

  test('catalogue states the planar scope honestly', () => {
    const catalogue = boundaryFillCatalogue();
    expect(catalogue.boundaryKinds).toEqual(['plane']);
    expect(catalogue.limitations.join(' ')).toContain('curved');
  });
});
