import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  dragEnvelopeMeshHandle,
  envelopeMeshHandleAt,
  envelopeMeshHandles,
  envelopeMeshLines,
  resetEnvelopeMeshPoint,
  resizeEnvelopeMesh,
} from '../../../plugins/vector/functions/illustrator/envelope-mesh-handles';
import type { EnvelopeSpec } from '../../../plugins/vector/functions/illustrator/model';
const bounds = { x: 100, y: 50, width: 200, height: 100 };

const mesh = (patch: Partial<EnvelopeSpec> = {}): EnvelopeSpec => ({
  mode: 'mesh',
  style: 'arc',
  bend: 50,
  horizontal: 0,
  vertical: 0,
  rows: 2,
  columns: 2,
  meshPoints: [],
  fidelity: 100,
  preserveShape: false,
  distortAppearance: true,
  distortPattern: true,
  distortGradient: true,
  ...patch,
});

describe('envelope mesh handles', () => {
  test('handles cover the grid with rest points, offsets and kinds', () => {
    const spec = mesh({ meshPoints: [{ x: 0.1, y: -0.2 }] });
    const handles = envelopeMeshHandles(spec, bounds);
    expect(handles).toHaveLength(9);
    expect(handles[0]).toEqual({
      index: 0,
      row: 0,
      col: 0,
      point: { x: 120, y: 30 },
      restPoint: { x: 100, y: 50 },
      offset: { x: 0.1, y: -0.2 },
      kind: 'corner',
    });
    expect(handles[4]?.kind).toBe('interior');
    expect(handles[4]?.point).toEqual({ x: 200, y: 100 });
    expect(handles[1]?.kind).toBe('edge');
    expect(handles[8]?.point).toEqual({ x: 300, y: 150 });
  });

  test('non-mesh modes and degenerate bounds yield no handles', () => {
    expect(envelopeMeshHandles(mesh({ mode: 'warp' }), bounds)).toEqual([]);
    expect(envelopeMeshHandles(mesh(), { ...bounds, width: 0 })).toEqual([]);
    expect(envelopeMeshLines(mesh({ mode: 'top-object' }), bounds)).toEqual({
      rows: [],
      columns: [],
    });
  });

  test('mesh lines run through the displaced handles', () => {
    const spec = mesh({
      rows: 1,
      columns: 1,
      meshPoints: [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0.25, y: 0.5 },
      ],
    });
    const lines = envelopeMeshLines(spec, bounds);
    expect(lines.rows).toHaveLength(2);
    expect(lines.columns).toHaveLength(2);
    expect(lines.rows[1]?.[1]).toEqual({ x: 350, y: 200 });
    expect(lines.columns[1]?.[1]).toEqual({ x: 350, y: 200 });
    expect(lines.rows[0]).toEqual([
      { x: 100, y: 50 },
      { x: 300, y: 50 },
    ]);
  });

  test('hit test returns the nearest handle inside tolerance only', () => {
    const spec = mesh();
    expect(envelopeMeshHandleAt(spec, bounds, { x: 203, y: 97 }, 6)?.index).toBe(4);
    expect(envelopeMeshHandleAt(spec, bounds, { x: 230, y: 100 }, 6)).toBeNull();
    expect(envelopeMeshHandleAt(spec, bounds, { x: Number.NaN, y: 100 }, 6)).toBeNull();
  });
});

describe('envelope mesh drag', () => {
  test('dragging a handle lands it on the target point', () => {
    const spec = mesh();
    const patch = dragEnvelopeMeshHandle(spec, bounds, 4, { x: 240, y: 130 });
    expect(patch?.meshPoints).toHaveLength(9);
    expect(patch?.meshPoints[4]?.x).toBeCloseTo(0.2);
    expect(patch?.meshPoints[4]?.y).toBeCloseTo(0.3);
    const moved = envelopeMeshHandles({ ...spec, ...patch }, bounds);
    expect(moved[4]?.point.x).toBeCloseTo(240);
    expect(moved[4]?.point.y).toBeCloseTo(130);
    // Untouched points stay dense zeroes so indices never shift.
    expect(patch?.meshPoints[0]).toEqual({ x: 0, y: 0 });
  });

  test('constrainAxis locks the smaller canvas movement', () => {
    const spec = mesh({
      meshPoints: [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0.1 },
      ],
    });
    const patch = dragEnvelopeMeshHandle(
      spec,
      bounds,
      4,
      { x: 260, y: 112 },
      {
        constrainAxis: true,
      },
    );
    expect(patch?.meshPoints[4]?.x).toBeCloseTo(0.3);
    expect(patch?.meshPoints[4]?.y).toBe(0.1);
  });

  test('snap rounds offsets to the normalised increment', () => {
    const patch = dragEnvelopeMeshHandle(mesh(), bounds, 0, { x: 123, y: 57 }, { snap: 0.05 });
    expect(patch?.meshPoints[0]?.x).toBeCloseTo(0.1);
    expect(patch?.meshPoints[0]?.y).toBeCloseTo(0.05);
  });

  test('invalid drags refuse with null', () => {
    expect(dragEnvelopeMeshHandle(mesh({ mode: 'warp' }), bounds, 0, { x: 0, y: 0 })).toBeNull();
    expect(dragEnvelopeMeshHandle(mesh(), bounds, 9, { x: 0, y: 0 })).toBeNull();
    expect(dragEnvelopeMeshHandle(mesh(), bounds, -1, { x: 0, y: 0 })).toBeNull();
    expect(
      dragEnvelopeMeshHandle(mesh(), bounds, 0, { x: Number.POSITIVE_INFINITY, y: 0 }),
    ).toBeNull();
    expect(dragEnvelopeMeshHandle(mesh(), { ...bounds, height: 0 }, 0, { x: 0, y: 0 })).toBeNull();
  });

  test('reset returns one point to rest and keeps the rest', () => {
    const spec = mesh({
      meshPoints: Array.from({ length: 9 }, () => ({ x: 0.1, y: 0.1 })),
    });
    const patch = resetEnvelopeMeshPoint(spec, 4);
    expect(patch?.meshPoints[4]).toEqual({ x: 0, y: 0 });
    expect(patch?.meshPoints[3]).toEqual({ x: 0.1, y: 0.1 });
    expect(resetEnvelopeMeshPoint(spec, 9)).toBeNull();
    expect(resetEnvelopeMeshPoint(mesh({ mode: 'warp' }), 0)).toBeNull();
  });
});

describe('envelope mesh resize', () => {
  test('same-size resize is the identity on offsets', () => {
    const meshPoints = Array.from({ length: 9 }, (_, i) => ({ x: i / 100, y: -i / 50 }));
    const patch = resizeEnvelopeMesh(mesh({ meshPoints }), 2, 2);
    expect(patch?.rows).toBe(2);
    expect(patch?.columns).toBe(2);
    patch?.meshPoints.forEach((point, i) => {
      expect(point.x).toBeCloseTo(meshPoints[i]?.x ?? 0);
      expect(point.y).toBeCloseTo(meshPoints[i]?.y ?? 0);
    });
  });

  test('refining the grid preserves corners and averages the centre', () => {
    const spec = mesh({
      rows: 1,
      columns: 1,
      meshPoints: [
        { x: 0, y: 0 },
        { x: 0.2, y: 0 },
        { x: 0, y: 0.4 },
        { x: 0.2, y: 0.4 },
      ],
    });
    const patch = resizeEnvelopeMesh(spec, 2, 2);
    expect(patch?.meshPoints).toHaveLength(9);
    expect(patch?.meshPoints[0]).toEqual({ x: 0, y: 0 });
    expect(patch?.meshPoints[8]).toEqual({ x: 0.2, y: 0.4 });
    expect(patch?.meshPoints[4]?.x).toBeCloseTo(0.1);
    expect(patch?.meshPoints[4]?.y).toBeCloseTo(0.2);
  });

  test('coarsening samples the old field and sizes clamp', () => {
    const spec = mesh({
      meshPoints: Array.from({ length: 9 }, (_, i) => ({ x: i, y: 0 })),
    });
    const patch = resizeEnvelopeMesh(spec, 1, 1);
    expect(patch?.meshPoints.map((p) => p.x)).toEqual([0, 2, 6, 8]);
    expect(resizeEnvelopeMesh(spec, 0, 500)?.rows).toBe(1);
    expect(resizeEnvelopeMesh(spec, 0, 500)?.columns).toBe(100);
    expect(resizeEnvelopeMesh(spec, Number.NaN, 2)).toBeNull();
    expect(resizeEnvelopeMesh(mesh({ mode: 'warp' }), 2, 2)).toBeNull();
  });
});
