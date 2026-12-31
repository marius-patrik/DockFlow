import { describe, expect, test } from 'bun:test';
import { addFreeformLine } from '@dockflow/plugin-vector/functions/illustrator/add-freeform-line';
import { addFreeformPoint } from '@dockflow/plugin-vector/functions/illustrator/add-freeform-point';
import { addGradientStop } from '@dockflow/plugin-vector/functions/illustrator/add-gradient-stop';
import { applyGradientDrag } from '@dockflow/plugin-vector/functions/illustrator/apply-gradient-drag';
import { applyGradientToSelection } from '@dockflow/plugin-vector/functions/illustrator/apply-gradient-to-selection';
import { createGradientMesh } from '@dockflow/plugin-vector/functions/illustrator/create-gradient-mesh';
import { deleteFreeformPoint } from '@dockflow/plugin-vector/functions/illustrator/delete-freeform-point';
import { expandMesh } from '@dockflow/plugin-vector/functions/illustrator/expand-mesh';
import { gradientAnnotator } from '@dockflow/plugin-vector/functions/illustrator/gradient-annotator';
import { meshPointOp } from '@dockflow/plugin-vector/functions/illustrator/mesh-point-op';
import {
  createDocument,
  defaultAppearance,
  fillItem,
  type GradientPaint,
  normalizeDocument,
  normalizePaint,
  type Swatch,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveGradientStop } from '@dockflow/plugin-vector/functions/illustrator/move-gradient-stop';
import { paintColorAt } from '@dockflow/plugin-vector/functions/illustrator/paint-color-at';
import { releaseMesh } from '@dockflow/plugin-vector/functions/illustrator/release-mesh';
import { removeGradientStop } from '@dockflow/plugin-vector/functions/illustrator/remove-gradient-stop';
import { reverseGradient } from '@dockflow/plugin-vector/functions/illustrator/reverse-gradient';
import { sampleFreeform } from '@dockflow/plugin-vector/functions/illustrator/sample-freeform';
import { sampleGradientAt } from '@dockflow/plugin-vector/functions/illustrator/sample-gradient-at';
import { sampleGradientStops } from '@dockflow/plugin-vector/functions/illustrator/sample-gradient-stops';
import { sampleMesh } from '@dockflow/plugin-vector/functions/illustrator/sample-mesh';
import { setGradientStop } from '@dockflow/plugin-vector/functions/illustrator/set-gradient-stop';
import { exportSvg, importSvg } from '@dockflow/plugin-vector/functions/illustrator/svg';
import { updateFreeformPoint } from '@dockflow/plugin-vector/functions/illustrator/update-freeform-point';

const bw: GradientPaint = {
  type: 'gradient',
  gradientType: 'linear',
  angle: 0,
  aspectRatio: 1,
  stops: [
    { offset: 0, color: '#000000', opacity: 1 },
    { offset: 1, color: '#ffffff', opacity: 1 },
  ],
};
const bounds = { x: 0, y: 0, width: 100, height: 100 };

describe('gradient stops + midpoints', () => {
  test('add/move/remove/set stops, min two kept', () => {
    const added = addGradientStop(bw, 0.5);
    expect(added.stops).toHaveLength(3);
    expect(added.stops[1]!.color).toBe('#808080');
    expect(removeGradientStop(bw, 0).stops).toHaveLength(2);
    expect(removeGradientStop(added, 1).stops).toHaveLength(2);
    const moved = moveGradientStop(added, 1, 0.25);
    expect(moved.stops[1]!.offset).toBe(0.25);
    const set = setGradientStop(bw, 0, { color: '#ff0000', opacity: 0.5, midpoint: 0.25 });
    expect(set.stops[0]).toMatchObject({ color: '#ff0000', opacity: 0.5, midpoint: 0.25 });
  });
  test('midpoint diamond shifts the 50% mix point', () => {
    const paint = setGradientStop(bw, 0, { midpoint: 0.25 });
    const atMid = sampleGradientStops(paint.stops, 0.25, []);
    expect(atMid.r).toBeCloseTo(0.5, 5);
    expect(sampleGradientStops(paint.stops, 0.5, []).r).toBeGreaterThan(0.6);
    expect(sampleGradientStops(bw.stops, 0.5, []).r).toBeCloseTo(0.5, 5);
  });
  test('reverse flips stops, midpoint and vector', () => {
    const paint: GradientPaint = {
      ...bw,
      vector: { x1: 0, y1: 0.5, x2: 1, y2: 0.5 },
      stops: [
        { offset: 0, color: '#000000', opacity: 1, midpoint: 0.25 },
        { offset: 1, color: '#ffffff', opacity: 1 },
      ],
    };
    const reversed = reverseGradient(paint);
    expect(reversed.stops[0]!.color).toBe('#ffffff');
    expect(reversed.vector?.x1).toBe(1);
    expect(reversed.angle).toBe(180);
  });
  test('global/spot stop identity + tint follows swatch', () => {
    const swatches: Swatch[] = [
      { id: 'spot-1', name: 'Spot Red', color: '#ff0000', kind: 'spot', global: false },
    ];
    const paint = setGradientStop(bw, 0, { swatchId: 'spot-1' });
    expect(sampleGradientStops(paint.stops, 0, swatches).r).toBe(1);
    const tinted = setGradientStop(paint, 0, { tint: 50 });
    const c = sampleGradientStops(tinted.stops, 0, swatches);
    expect(c.g).toBeGreaterThan(0.4);
    // Redefining the spot swatch recolours the stop live.
    swatches[0]!.color = '#00ff00';
    expect(sampleGradientStops(paint.stops, 0, swatches).g).toBe(1);
  });
});

describe('annotator + Gradient tool', () => {
  test('drag sets vector + angle; annotator lists stops/midpoints', () => {
    const paint = applyGradientDrag(bw, { x: 0, y: 0 }, { x: 100, y: 100 }, bounds);
    expect(paint.vector).toEqual({ x1: 0, y1: 0, x2: 1, y2: 1 });
    expect(paint.angle).toBeCloseTo(45, 5);
    const annotator = gradientAnnotator(addGradientStop(paint, 0.5), bounds);
    expect(annotator.stops).toHaveLength(3);
    expect(annotator.midpoints).toHaveLength(2);
    expect(annotator.stops[1]!.point).toEqual({ x: 50, y: 50 });
  });
  test('vector + focal sampling; dither deterministic', () => {
    const paint = applyGradientDrag(bw, { x: 25, y: 50 }, { x: 75, y: 50 }, bounds);
    expect(sampleGradientAt(paint, { x: 25, y: 50 }, bounds, []).r).toBeCloseTo(0, 5);
    expect(sampleGradientAt(paint, { x: 50, y: 50 }, bounds, []).r).toBeCloseTo(0.5, 5);
    const radial: GradientPaint = { ...bw, gradientType: 'radial', focal: { x: 0.2, y: 0.5 } };
    expect(sampleGradientAt(radial, { x: 20, y: 50 }, bounds, []).r).toBeCloseTo(0, 5);
    const dithered = { ...bw, dither: true };
    const a = sampleGradientAt(dithered, { x: 50, y: 50 }, bounds, []);
    const b = sampleGradientAt(dithered, { x: 50, y: 50 }, bounds, []);
    expect(a).toEqual(b);
    expect(Math.abs(a.r - 0.5)).toBeLessThan(0.01);
  });
  test('stroke along/across modes use stroke-local coordinates', () => {
    const along: GradientPaint = { ...bw, strokeMode: 'along' };
    expect(sampleGradientAt(along, { x: 0, y: 0 }, bounds, [], { strokeU: 1 }).r).toBe(1);
    const across: GradientPaint = { ...bw, strokeMode: 'across' };
    expect(sampleGradientAt(across, { x: 0, y: 0 }, bounds, [], { strokeV: 0 }).r).toBe(0);
  });
});

describe('freeform gradients', () => {
  test('points mode sampling + spread + point ops', () => {
    let paint = addFreeformPoint(bw, { x: 0, y: 0.5, color: '#ff0000' });
    paint = addFreeformPoint(paint, { x: 1, y: 0.5, color: '#0000ff' });
    expect(paint.gradientType).toBe('freeform');
    const nearRed = sampleFreeform(paint, 0.05, 0.5, []);
    expect(nearRed.r).toBeGreaterThan(nearRed.b);
    const id = paint.freeform!.points[0]!.id as string;
    paint = updateFreeformPoint(paint, id, { x: 0.2 });
    expect(paint.freeform!.points[0]!.x).toBe(0.2);
    paint = deleteFreeformPoint(paint, id);
    expect(paint.freeform?.points.some((p) => p.id === id)).toBe(false);
  });
  test('lines mode connected stops', () => {
    const paint = addFreeformLine(bw, [
      { x: 0, y: 0, color: '#ff0000' },
      { x: 1, y: 0, color: '#0000ff' },
    ]);
    expect(paint.freeform?.mode).toBe('lines');
    const nearStart = sampleFreeform(paint, 0.02, 0.02, []);
    expect(nearStart.r).toBeGreaterThan(nearStart.b);
    const nearEnd = sampleFreeform(paint, 0.98, 0.02, []);
    expect(nearEnd.b).toBeGreaterThan(nearEnd.r);
  });
});

describe('gradient mesh', () => {
  test('create/sample/point .dev/ops/expand/release', () => {
    const paint = createGradientMesh(bw, 2, 2, { appearance: 'to-center', highlight: 50 });
    expect(paint.mesh?.points).toHaveLength(9);
    expect(sampleMesh(paint, 0, 0, []).r).toBeCloseTo(0, 2);
    const grown = meshPointOp(paint, { kind: 'add-row' });
    expect(grown.mesh?.rows).toBe(3);
    expect(grown.mesh?.points).toHaveLength(12);
    const shrunk = meshPointOp(grown, { kind: 'delete-col', col: 0 });
    expect(shrunk.mesh?.cols).toBe(1);
    const recoloured = meshPointOp(paint, {
      kind: 'update',
      pointId: paint.mesh!.points[4]!.id as string,
      patch: { color: '#00ff00', handleOut: { x: 0.2, y: 0 } },
    });
    expect(sampleMesh(recoloured, 0.5, 0.5, []).g).toBeGreaterThan(0.8);
    expect(releaseMesh(paint).gradientType).toBe('linear');

    const doc = createDocument();
    const node: VectorNode = {
      kind: 'shape',
      id: 'rect-1',
      name: 'Rect',
      layerId: doc.activeLayerId,
      visible: true,
      locked: false,
      shape: 'rect',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      appearance: { opacity: 1, items: [fillItem(paint)] },
    } as unknown as VectorNode;
    doc.nodes = [node];
    const expanded = expandMesh(doc, 'rect-1');
    expect(expanded.nodes).toHaveLength(4);
    expect(expanded.nodes[0]!.kind).toBe('path');
  });
});

describe('document ops + normalisation + SVG', () => {
  test('apply to selection fill/stroke; junk repair', () => {
    const doc = createDocument();
    doc.nodes = [
      {
        kind: 'shape',
        id: 'a',
        name: 'A',
        layerId: doc.activeLayerId,
        visible: true,
        locked: false,
        shape: 'rect',
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        appearance: defaultAppearance(),
      } as unknown as VectorNode,
    ];
    const next = applyGradientToSelection(doc, ['a'], bw, 'fill');
    expect(next.nodes[0]!.appearance.items.some((i) => i.paint.type === 'gradient')).toBe(true);
    const junk = normalizePaint({
      type: 'gradient',
      gradientType: 'bogus',
      stops: [{ offset: 2, color: '#fff', opacity: 9, midpoint: 5 }],
      freeform: { mode: 'lines', spread: 999, points: [{ color: '#000' }], lines: [] },
      mesh: { rows: 99, cols: 0, points: [] },
    });
    expect(junk.type).toBe('gradient');
    if (junk.type === 'gradient') {
      expect(junk.gradientType).toBe('linear');
      expect(junk.stops).toHaveLength(2);
      expect(junk.freeform?.spread).toBe(100);
      expect(junk.mesh?.rows).toBe(32);
    }
    const roundTripped = normalizeDocument(JSON.parse(JSON.stringify(next)));
    expect(roundTripped.nodes[0]!.appearance.items.some((i) => i.paint.type === 'gradient')).toBe(
      true,
    );
  });
  test('paintColorAt honours freeform/mesh; SVG exact round-trip', () => {
    const mesh = createGradientMesh(bw, 2, 2);
    expect(paintColorAt(mesh, { x: 0, y: 0 }, bounds, []).r).toBeCloseTo(0, 2);
    const doc = createDocument();
    doc.nodes = [
      {
        kind: 'shape',
        id: 'a',
        name: 'A',
        layerId: doc.activeLayerId,
        visible: true,
        locked: false,
        shape: 'rect',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        appearance: { opacity: 1, items: [fillItem(mesh)] },
      } as unknown as VectorNode,
    ];
    const svg = exportSvg(doc);
    expect(svg).toContain('data-dockflow-gradient');
    const imported = importSvg(svg);
    const paints = imported.nodes.flatMap((n) => n.appearance.items.map((i) => i.paint));
    expect(paints.some((p) => p.type === 'gradient' && p.gradientType === 'mesh')).toBe(true);
    const linear = exportSvg({
      ...doc,
      nodes: doc.nodes.map((n) => ({
        ...n,
        appearance: {
          opacity: 1,
          items: [
            fillItem(
              setGradientStop(applyGradientDrag(bw, { x: 0, y: 0 }, { x: 100, y: 0 }, bounds), 0, {
                midpoint: 0.25,
              }),
            ),
          ],
        },
      })),
    });
    expect(linear).toContain('linearGradient');
    expect(linear).toContain('offset="0.25"');
  });
});
