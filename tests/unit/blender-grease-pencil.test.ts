import { describe, expect, test } from 'bun:test';
import {
  applyGreasePencilOperator,
  defaultFillOptions,
  defaultGreasePencil,
  defaultGreasePencilBrush,
  drawStrokePoints,
  evaluateGreasePencil,
  fillRegion,
  greasePencilMesh,
  interpolateStrokes,
  onionGhostFrames,
  simplifyStroke,
} from '../../src/lib/blender/grease-pencil';
import type { GreasePencilStroke, Vec3 } from '../../src/lib/blender/scene-types';
import { defaultSceneDocument } from '../../src/lib/blender/scene-types';

const square = (materialId = 'm'): GreasePencilStroke => ({
  id: 'square',
  materialId,
  cyclic: true,
  caps: 'round',
  fill: false,
  depthOrder: 0,
  points: (
    [
      [-1, -1, 0],
      [1, -1, 0],
      [1, 1, 0],
      [-1, 1, 0],
    ] as Vec3[]
  ).map((co) => ({
    co,
    radius: 0.05,
    opacity: 1,
    rotation: 0,
    uv: [0, 0] as [number, number],
    pressure: 1,
  })),
});

describe('grease pencil draw', () => {
  test('dab spacing resamples long segments', () => {
    const brush = { ...defaultGreasePencilBrush('pen'), radius: 0.1, hardness: 1 };
    const points = drawStrokePoints([{ co: [0, 0, 0] }, { co: [1, 0, 0] }], brush);
    expect(points.length).toBeGreaterThan(5);
    expect(points[0]?.co[0]).toBe(0);
    expect(points[points.length - 1]?.co[0]).toBeCloseTo(1, 5);
  });

  test('stabilizer pulls points toward the smoothed path', () => {
    const samples = [
      { co: [0, 0, 0] as Vec3 },
      { co: [0.5, 1, 0] as Vec3 },
      { co: [1, 0, 0] as Vec3 },
    ];
    const raw = drawStrokePoints(samples, { ...defaultGreasePencilBrush('ink'), stabilizer: 0 });
    const smooth = drawStrokePoints(samples, {
      ...defaultGreasePencilBrush('ink'),
      stabilizer: 0.9,
    });
    const maxY = (pts: typeof raw) => Math.max(...pts.map((p) => p.co[1]));
    expect(maxY(smooth)).toBeLessThan(maxY(raw));
  });

  test('seeded jitter is deterministic', () => {
    const brush = { ...defaultGreasePencilBrush('chalk'), seed: 42 };
    const samples = [{ co: [0, 0, 0] as Vec3 }, { co: [1, 0, 0] as Vec3 }];
    expect(drawStrokePoints(samples, brush)).toEqual(drawStrokePoints(samples, brush));
    expect(drawStrokePoints(samples, { ...brush, seed: 7 })).not.toEqual(
      drawStrokePoints(samples, brush),
    );
  });

  test('pressure curve scales radius and opacity', () => {
    const brush = { ...defaultGreasePencilBrush('pen'), pressureCurve: 2 };
    const points = drawStrokePoints(
      [
        { co: [0, 0, 0], pressure: 0.5 },
        { co: [0.01, 0, 0], pressure: 0.5 },
      ],
      brush,
    );
    expect(points[0]?.pressure).toBeCloseTo(0.25, 5);
  });
});

describe('grease pencil fill', () => {
  test('fills enclosed region, reports leakage outside', () => {
    const inside = fillRegion([square()], [0, 0, 0], 'm', defaultFillOptions());
    expect(inside.leakage).toBe(false);
    expect(inside.stroke?.fill).toBe(true);
    expect(inside.stroke?.points.length).toBe(4);
    const outside = fillRegion([square()], [5, 5, 0], 'm', defaultFillOptions());
    expect(outside.leakage).toBe(true);
    expect(outside.stroke).toBeNull();
  });

  test('threshold closes small gaps; dilate scales region', () => {
    const open = square();
    open.cyclic = false;
    open.points.push({ ...(open.points[0] as object), co: [-0.9, -0.9, 0] } as never);
    const filled = fillRegion([open], [0, 0, 0], 'm', {
      ...defaultFillOptions(),
      threshold: 0.2,
      dilate: 0.5,
    });
    expect(filled.leakage).toBe(false);
    expect(Math.max(...(filled.stroke?.points.map((p) => p.co[0]) ?? []))).toBeGreaterThan(1.4);
  });
});

describe('grease pencil edit + keyframes', () => {
  test('subdivide then dissolve round-trips point count', () => {
    const document = defaultSceneDocument();
    const { objectId } = applyGreasePencilOperator(document, 'add', { preset: 'stroke' });
    const data = document.objects.find((o) => o.id === objectId)?.greasePencil;
    const before = data?.layers[0]?.frames[0]?.strokes[0]?.points.length ?? 0;
    applyGreasePencilOperator(document, 'subdivide', { objectId });
    expect(data?.layers[0]?.frames[0]?.strokes[0]?.points.length).toBe(before * 2 - 1);
    applyGreasePencilOperator(document, 'dissolve', { objectId });
    expect(data?.layers[0]?.frames[0]?.strokes[0]?.points.length).toBe(before);
  });

  test('keyframe interpolation midpoint by resample', () => {
    const a = square();
    const b = square();
    b.points = b.points.map((p) => ({ ...p, co: [p.co[0] + 2, p.co[1], p.co[2]] as Vec3 }));
    const mid = interpolateStrokes([a], [b], 0.5);
    expect(mid[0]?.points[0]?.co[0]).toBeCloseTo(0, 5);
  });

  test('breakdown + onion selection', () => {
    const data = defaultGreasePencil('stroke');
    const layer = data.layers[0] as NonNullable<(typeof data.layers)[0]>;
    layer.frames.push({
      frame: 21,
      type: 'keyframe',
      strokes: structuredClone(layer.frames[0]?.strokes ?? []),
    });
    const document = defaultSceneDocument();
    document.objects.push({
      id: 'gp',
      name: 'GP',
      kind: 'greasePencil',
      greasePencil: data,
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      color: '#000000',
      visible: true,
    });
    applyGreasePencilOperator(document, 'keyframeBreakdown', { objectId: 'gp', frame: 11 });
    expect(layer.frames.map((f) => f.frame)).toEqual([1, 11, 21]);
    expect(layer.frames[1]?.type).toBe('breakdown');
    const ghosts = onionGhostFrames(layer, 11, data.onion);
    expect(ghosts.map((g) => g.side).sort()).toEqual(['after', 'before']);
    const evaluation = evaluateGreasePencil(data, 11);
    expect(evaluation.ghosts.length).toBeGreaterThan(0);
  });

  test('simplify removes collinear points', () => {
    const stroke = square();
    stroke.cyclic = false;
    stroke.points = [0, 0.25, 0.5, 0.75, 1].map((x) => ({
      co: [x, 0, 0] as Vec3,
      radius: 0.05,
      opacity: 1,
      rotation: 0,
      uv: [x, 0] as [number, number],
      pressure: 1,
    }));
    expect(simplifyStroke(stroke, 0.01).points.length).toBe(2);
  });
});

describe('grease pencil convert + mesh', () => {
  test('convert to curve preserves points; mesh has ribbon faces', () => {
    const document = defaultSceneDocument();
    const { objectId } = applyGreasePencilOperator(document, 'add', { preset: 'monkey' });
    const converted = applyGreasePencilOperator(document, 'convertToCurve', { objectId });
    const curve = document.objects.find((o) => o.id === converted.createdObjectId);
    expect(curve?.kind).toBe('curve');
    expect(curve?.curve?.splines.length).toBe(6);
    const data = document.objects.find((o) => o.id === objectId)?.greasePencil;
    const mesh = greasePencilMesh(data as NonNullable<typeof data>, 1);
    expect(mesh.vertices.length).toBeGreaterThan(50);
    expect(mesh.faces.length).toBeGreaterThan(50);
  });

  test('draw + fill + erase through operators', () => {
    const document = defaultSceneDocument();
    const { objectId } = applyGreasePencilOperator(document, 'add', { preset: 'blank' });
    applyGreasePencilOperator(document, 'draw', {
      objectId,
      samples: [
        { co: [-1, -1, 0] },
        { co: [1, -1, 0] },
        { co: [1, 1, 0] },
        { co: [-1, 1, 0] },
        { co: [-1, -1, 0] },
      ],
    });
    const filled = applyGreasePencilOperator(document, 'fill', {
      objectId,
      seedPoint: [0, 0, 0],
    });
    expect(filled.leakage).toBe(false);
    applyGreasePencilOperator(document, 'erase', {
      objectId,
      brush: { kind: 'eraserPoint', radius: 0.2 },
      samples: [{ co: [0, -1, 0] }],
    });
    const data = document.objects.find((o) => o.id === objectId)?.greasePencil;
    const strokes = data?.layers[0]?.frames[0]?.strokes ?? [];
    expect(strokes.some((s) => s.fill)).toBe(true);
    expect(strokes.filter((s) => !s.fill).length).toBeGreaterThan(1);
  });

  test('line art preset is a stated deferral', () => {
    const document = defaultSceneDocument();
    expect(() => applyGreasePencilOperator(document, 'add', { preset: 'lineArt' })).toThrow(
      /slice 37/,
    );
  });
});
