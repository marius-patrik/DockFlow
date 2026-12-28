import { describe, expect, test } from 'bun:test';
import {
  bridgeForm,
  clearFormSymmetry,
  editForm,
  expandFormSymmetry,
  fillFormHole,
  formBrowser,
  formCatalogue,
  formEdges,
  formFromFaceGrid,
  formPrimitive,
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
} from '../../src/lib/cad/form';

describe('cad form / T-spline sculpting (slice 33)', () => {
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
