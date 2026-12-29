import { describe, expect, test } from 'bun:test';
import {
  analyzeForm,
  applyFormOperations,
  bridgeForm,
  clearFormSymmetry,
  editForm,
  expandFormSymmetry,
  fillFormHole,
  formBrowser,
  formCatalogue,
  formEdges,
  formFromFaceGrid,
  formNetFromRect,
  formPrimitive,
  formPrimitiveNet,
  insertFormEdge,
  insertFormPoint,
  interpolateForm,
  mergeFormEdges,
  pullForm,
  resolveForm,
  selectionVertices,
  setFormCrease,
  subdivideForm,
  thickenForm,
  validateForm,
  weldFormVertices,
} from '../../../packages/client/src/lib/cad/form';

describe('cad form / T-spline sculpting (slice 33)', () => {
  test('catalogue lists primitives, modes, operations', () => {
    const catalogue = formCatalogue();
    expect(catalogue.primitives).toEqual([
      'box',
      'cylinder',
      'sphere',
      'torus',
      'quadball',
      'plane',
      'pipe',
    ]);
    expect(catalogue.displayModes).toEqual(['smooth', 'box', 'smoothBox']);
    expect(catalogue.selectionModes).toEqual(['face', 'edge', 'vertex']);
    expect(catalogue.operations).toContain('circularSymmetry');
  });

  test('primitive nets: closed solids, open plane/pipe, exact box volume', () => {
    const box = analyzeForm(formPrimitiveNet('box', [40, 30, 20], [2, 2]));
    expect(box.closed).toBe(true);
    expect(box.volume).toBeCloseTo(24000);
    expect(box.area).toBeCloseTo(5200);
    expect(box.starPoints.length).toBe(8);
    for (const primitive of ['cylinder', 'sphere', 'torus', 'quadball'] as const) {
      const analysis = analyzeForm(formPrimitiveNet(primitive, [40, 30, 20], [8, 6]));
      expect(analysis.closed).toBe(true);
      expect(analysis.volume).toBeGreaterThan(0);
    }
    const plane = analyzeForm(formPrimitiveNet('plane', [40, 30, 0], [4, 3]));
    expect(plane.closed).toBe(false);
    expect(plane.area).toBeCloseTo(1200);
    expect(analyzeForm(formPrimitiveNet('pipe', [20, 0, 50], [8, 2])).closed).toBe(false);
  });

  test('edit triad with soft falloff moves selection most', () => {
    const net = formPrimitiveNet('plane', [40, 40, 0], [4, 4]);
    const centre = net.vertices.findIndex((p) => p[0] === 0 && p[1] === 0);
    const { net: edited, warnings } = applyFormOperations(net, [
      {
        op: 'edit',
        selection: [centre],
        translation: [0, 0, 10],
        falloffRadius: 25,
      },
    ]);
    expect(warnings).toEqual([]);
    expect(edited.vertices[centre]?.[2]).toBeCloseTo(10);
    const neighbour = edited.vertices.find((p) => p[0] === 10 && p[1] === 0);
    expect(neighbour?.[2]).toBeGreaterThan(0);
    expect(neighbour?.[2]).toBeLessThan(10);
    const corner = edited.vertices.find((p) => p[0] === -20 && p[1] === -20);
    expect(corner?.[2]).toBe(0);
    const rotated = applyFormOperations(net, [
      { op: 'edit', selection: [centre], rotationAxis: 'z', rotationAngle: 90, scale: [2, 1, 1] },
    ]);
    expect(rotated.warnings).toEqual([]);
    expect(
      applyFormOperations(net, [{ op: 'edit', selection: [999] }]).warnings.length,
    ).toBeGreaterThan(0);
  });

  test('insert edge/point, subdivide, bridge, fill hole', () => {
    const plane = formPrimitiveNet('plane', [40, 40, 0], [2, 2]);
    const inserted = applyFormOperations(plane, [
      { op: 'insertEdge', edge: [0, 1] },
      { op: 'insertPoint', face: 0, u: 0.5, v: 0.5 },
    ]);
    expect(inserted.net.vertices.length).toBe(plane.vertices.length + 2);
    const subdivided = applyFormOperations(plane, [{ op: 'subdivide' }]);
    expect(subdivided.net.faces.length).toBe(plane.faces.length * 4);
    expect(analyzeForm(subdivided.net).tJunctions).toEqual([]);
    const local = applyFormOperations(plane, [{ op: 'subdivide', faces: [0] }]);
    expect(analyzeForm(local.net).tJunctions.length).toBeGreaterThan(0);
    const filled = applyFormOperations(formPrimitiveNet('pipe', [20, 0, 40], [6, 1]), [
      { op: 'fillHole' },
    ]);
    expect(analyzeForm(filled.net).boundaryEdgeCount).toBeLessThan(
      analyzeForm(formPrimitiveNet('pipe', [20, 0, 40], [6, 1])).boundaryEdgeCount,
    );
    const bridged = applyFormOperations(plane, [{ op: 'bridge', a: [0, 1], b: [6, 7] }]);
    expect(bridged.net.faces.length).toBe(plane.faces.length + 2);
  });

  test('crease, weld, merge edges, symmetry, circular symmetry', () => {
    const box = formPrimitiveNet('box', [40, 40, 40], [2, 2]);
    const creased = applyFormOperations(box, [
      { op: 'crease', edges: [[0, 1]] },
      { op: 'subdivide' },
    ]);
    expect(creased.net.creases.length).toBeGreaterThan(0);
    const uncreased = applyFormOperations(box, [
      { op: 'crease', edges: [[0, 1]] },
      { op: 'crease', edges: [[0, 1]], creased: false },
    ]);
    expect(uncreased.net.creases).toEqual([]);
    const welded = applyFormOperations(box, [{ op: 'weld', vertices: [0, 1] }]);
    expect(analyzeForm(welded.net).edgeCount).toBeLessThan(analyzeForm(box).edgeCount);
    const merged = applyFormOperations(box, [{ op: 'mergeEdges', a: [0, 1], b: [2, 3] }]);
    expect(merged.warnings).toEqual([]);
    const mirrored = applyFormOperations(formPrimitiveNet('plane', [40, 40, 0], [2, 2]), [
      { op: 'symmetry', plane: 'YZ', offset: 0 },
      { op: 'edit', selection: [0], translation: [0, 0, 5] },
      { op: 'symmetry', clear: true },
    ]);
    expect(mirrored.state.symmetry).toBeNull();
    const radial = applyFormOperations(formPrimitiveNet('plane', [20, 20, 0], [1, 1]), [
      { op: 'circularSymmetry', axis: 'z', count: 4 },
    ]);
    expect(radial.net.faces.length).toBe(4);
  });

  test('thicken, pull, convert, interpolate, resolve warnings', () => {
    const resolved = resolveForm({
      primitive: 'quadball',
      size: [60, 60, 60],
      segments: [3, 3],
      displayMode: 'smooth',
      selectionMode: 'face',
      operations: [
        { op: 'thicken', thickness: 2, direction: 'both' },
        { op: 'convert', target: 'surface' },
      ],
    });
    expect(resolved.analysis.closed).toBe(true);
    expect(resolved.state.thicken?.thickness).toBe(2);
    expect(resolved.state.convert).toBe('surface');
    expect(resolved.smooth.faceCount).toBe(resolved.analysis.faceCount * 4);
    const pulled = applyFormOperations(formPrimitiveNet('plane', [40, 40, 0], [1, 1]), [
      { op: 'pull', referencePoints: [[0, 0, 30]], strength: 0.5 },
    ]);
    expect(pulled.net.vertices.every((p) => p[2] === 15)).toBe(true);
    const smooth = interpolateForm(formPrimitiveNet('box', [40, 40, 40], [1, 1]), 1);
    expect(smooth.faces.length).toBe(24);
    expect(resolveForm({ primitive: 'bogus' as never }).warnings.length).toBeGreaterThan(0);
    expect(
      resolveForm({ operations: [{ op: 'thicken', thickness: -1 }] }).warnings.length,
    ).toBeGreaterThan(0);
  });

  test('self-intersection warning and B-rep face seed net', () => {
    const crossing = analyzeForm({
      vertices: [
        [0, 0, 0],
        [10, 0, 0],
        [0, 10, 0],
        [2, 2, -5],
        [2, 2, 5],
        [8, 2, 0],
      ],
      faces: [
        [0, 1, 2],
        [3, 4, 5],
      ],
      creases: [],
    });
    expect(crossing.selfIntersections.length).toBeGreaterThan(0);
    expect(crossing.warnings.length).toBeGreaterThan(0);
    const seeded = analyzeForm(formNetFromRect([-10, -5, 7], [10, 5, 7], [2, 2]));
    expect(seeded.area).toBeCloseTo(200);
    expect(seeded.bbox.min[2]).toBeCloseTo(7);
  });
});

describe('cad form body API (slice 33, formPrimitive/validateForm)', () => {
  test('catalogue lists primitives, display and selection modes', () => {
    const catalogue = formCatalogue();
    expect(catalogue.primitives).toEqual([
      'box',
      'cylinder',
      'sphere',
      'torus',
      'quadball',
      'plane',
      'pipe',
    ]);
    expect(catalogue.displayModes).toEqual(['smooth', 'box', 'smoothBox']);
    expect(catalogue.selectionModes).toEqual(['face', 'edge', 'vertex']);
  });

  test('primitives are closed nets except plane/pipe', () => {
    for (const kind of ['box', 'cylinder', 'sphere', 'torus', 'quadball'] as const) {
      const { body, warnings } = formPrimitive(kind, 40, 2);
      expect(warnings).toEqual([]);
      expect(validateForm(body).closed).toBe(true);
      expect(validateForm(body).selfIntersections).toBe(0);
    }
    expect(validateForm(formPrimitive('plane', 40, 2).body).closed).toBe(false);
    expect(validateForm(formPrimitive('pipe', 40, 2).body).boundaryEdges).toBeGreaterThan(0);
    expect(validateForm(formPrimitive('torus', 40, 2).body).euler).toBe(0);
    expect(validateForm(formPrimitive('box', 40, 1).body).euler).toBe(2);
  });

  test('selection modes expand to vertices; edit triad + soft falloff', () => {
    const { body } = formPrimitive('plane', 40, 2);
    expect(selectionVertices(body, 'face', [0]).length).toBe(4);
    expect(selectionVertices(body, 'edge', [0]).length).toBe(2);
    expect(selectionVertices(body, 'vertex', [4])).toEqual([4]);
    const moved = editForm(body, { mode: 'vertex', ids: [4], translate: [0, 0, 10] });
    expect(moved.body.vertices[4]?.[2]).toBe(10);
    expect(moved.body.vertices[0]?.[2]).toBe(0);
    const soft = editForm(body, {
      mode: 'vertex',
      ids: [4],
      translate: [0, 0, 10],
      falloffMm: 30,
    });
    expect(soft.body.vertices[1]?.[2]).toBeGreaterThan(0);
    expect(soft.body.vertices[1]?.[2]).toBeLessThan(10);
    const rotated = editForm(body, { mode: 'face', ids: [0], rotateDeg: 90, axis: 'z' });
    expect(rotated.warnings).toEqual([]);
    const scaled = editForm(body, { mode: 'face', ids: [0], scaleFactor: 2 });
    expect(scaled.warnings).toEqual([]);
    expect(editForm(body, { ids: [] }).warnings.length).toBe(1);
  });

  test('insert edge/point, subdivide, bridge, fill hole', () => {
    const { body } = formPrimitive('plane', 40, 1);
    const split = insertFormEdge(body, 0);
    expect(split.body.faces.length).toBe(2);
    const pointed = insertFormPoint(body, 0);
    expect(pointed.body.faces.length).toBe(4);
    expect(pointed.body.vertices.length).toBe(5);
    const subdivided = subdivideForm(formPrimitive('box', 40, 1).body, 1);
    expect(subdivided.faces.length).toBe(24);
    expect(validateForm(subdivided).closed).toBe(true);
    const bridged = bridgeForm(formPrimitive('box', 40, 1).body, 0, 1);
    expect(bridged.warnings).toEqual([]);
    expect(bridged.body.faces.length).toBe(8);
    const filled = fillFormHole(body);
    expect(validateForm(filled.body).closed).toBe(true);
    expect(fillFormHole(formPrimitive('box', 40, 1).body).warnings.length).toBe(1);
  });

  test('crease/uncrease, weld, merge edges', () => {
    const { body } = formPrimitive('box', 40, 1);
    const creased = setFormCrease(body, 0, true);
    expect(creased.body.creases?.length).toBe(1);
    expect(formEdges(creased.body).filter((edge) => edge.crease).length).toBe(1);
    expect(setFormCrease(creased.body, 0, false).body.creases?.length).toBe(0);
    const welded = weldFormVertices(body, 0, 1);
    expect(welded.body.vertices.length).toBe(body.vertices.length - 1);
    const merged = mergeFormEdges(formPrimitive('plane', 40, 2).body, 0, 5);
    expect(merged.warnings).toEqual([]);
  });

  test('mirror + circular symmetry expand and clear', () => {
    const plane = formPrimitive('plane', 40, 1).body;
    const mirrored = { ...plane, symmetry: { kind: 'mirror', plane: 'YZ' } as const };
    const expanded = expandFormSymmetry(mirrored);
    expect(expanded.faces.length).toBe(2);
    expect(expanded.symmetry).toBeNull();
    expect(clearFormSymmetry(mirrored).faces.length).toBe(2);
    const circular = {
      ...plane,
      vertices: plane.vertices.map(([x, y, z]) => [x + 40, y, z] as [number, number, number]),
      symmetry: { kind: 'circular', axis: 'z', count: 4 } as const,
    };
    expect(expandFormSymmetry(circular).faces.length).toBe(4);
  });

  test('thicken, pull, interpolate, face conversion', () => {
    const plane = formPrimitive('plane', 40, 2).body;
    const thick = thickenForm(plane, 3, 'both');
    expect(validateForm(thick.body).closed).toBe(true);
    expect(thickenForm(plane, 0).warnings.length).toBe(1);
    const pulled = pullForm(plane, [[0, 0, 25]], 1);
    expect(Math.max(...pulled.body.vertices.map((v) => v[2]))).toBeGreaterThan(0);
    const interpolated = interpolateForm(formPrimitive('box', 40, 1).body, 2);
    expect(interpolated.limitFaces).toBe(96);
    expect(interpolated.limitVertices).toBeGreaterThan(interpolated.controlVertices);
    const converted = formFromFaceGrid({ width: 30, height: 20, segments: 3 });
    expect(converted.faces.length).toBe(9);
  });

  test('validation: star points, self-intersection, resolve + browser', () => {
    const box = formPrimitive('box', 40, 1).body;
    expect(validateForm(box).starPoints.length).toBe(8);
    const crossed = editForm(box, { mode: 'vertex', ids: [0], translate: [0, 0, -80] }).body;
    expect(validateForm(crossed).selfIntersections).toBeGreaterThan(0);
    const resolved = resolveForm({ kind: 'form', body: box, finish: 'solid' });
    expect(resolved.warnings).toEqual([]);
    expect(resolved.validation.closed).toBe(true);
    const open = resolveForm({
      kind: 'form',
      body: formPrimitive('plane', 40, 1).body,
      finish: 'solid',
    });
    expect(open.warnings.length).toBe(1);
    const browser = formBrowser([
      { id: 'f1', kind: 'form', name: 'Sculpt', body: box },
      { id: 'x', kind: 'extrude' },
    ]);
    expect(browser.length).toBe(1);
    expect(browser[0]?.closed).toBe(true);
  });
});
