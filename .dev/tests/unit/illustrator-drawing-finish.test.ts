import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
import { applyMatrix } from '@dockflow/plugin-vector/functions/illustrator/apply-matrix';
=======
import { applyMatrix } from '@dockflow/plugin-cad/functions/apply-matrix';
import { segmentIntersection } from '@dockflow/plugin-vector/functions/illustrator/drawing/segment-intersection';
>>>>>>> origin/agent/fix-final-devtools
import { freeTransformHandles } from '@dockflow/plugin-vector/functions/illustrator/free-transform-handles';
import { freeTransformMatrix } from '@dockflow/plugin-vector/functions/illustrator/free-transform-matrix';
import { freeTransformNodes } from '@dockflow/plugin-vector/functions/illustrator/free-transform-nodes';
import {
  createDocument,
  defaultAppearance,
  newId,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { pathIntersections } from '@dockflow/plugin-vector/functions/illustrator/path-intersections';
import { pencilWidthPoints } from '@dockflow/plugin-vector/functions/illustrator/pencil-width-points';
<<<<<<< HEAD
import { segmentIntersection } from '@dockflow/plugin-vector/functions/illustrator/segment-intersection';
=======
>>>>>>> origin/agent/fix-final-devtools
import { smartGuidesComplete } from '@dockflow/plugin-vector/functions/illustrator/smart-guides-complete';
import { snapDrawingPointComplete } from '@dockflow/plugin-vector/functions/illustrator/snap-drawing-point-complete';
import { strokePreview } from '@dockflow/plugin-vector/functions/illustrator/stroke-preview';
import { tangentHints } from '@dockflow/plugin-vector/functions/illustrator/tangent-hints';
import { variableWidthOutline } from '@dockflow/plugin-vector/functions/illustrator/variable-width-outline';
import { widthProfileAt } from '@dockflow/plugin-vector/functions/illustrator/width-profile-at';

const rect = (name: string, x: number, y: number, w: number, h: number): VectorNode => ({
  kind: 'path',
  id: newId(),
  name,
  subpaths: [
    {
      closed: true,
      anchors: [
        { point: { x, y } },
        { point: { x: x + w, y } },
        { point: { x: x + w, y: y + h } },
        { point: { x, y: y + h } },
      ],
    },
  ],
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
});
const docWith = (...nodes: VectorNode[]): VectorDocument => ({ ...createDocument(), nodes });

describe('intersection + tangent guides', () => {
  test('segment intersection exact + parallel null', () => {
    expect(
      segmentIntersection({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }),
    ).toEqual({ x: 5, y: 5 });
    expect(
      segmentIntersection({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 }),
    ).toBeNull();
  });
  test('overlapping rects cross at 2 points, deduped', () => {
    const doc = docWith(rect('A', 0, 0, 100, 100), rect('B', 50, 50, 100, 100));
    const hits = pathIntersections(doc);
    expect(hits.length).toBe(2);
    expect(
      hits.some((h) => Math.abs(h.point.x - 100) < 0.01 && Math.abs(h.point.y - 50) < 0.01),
    ).toBe(true);
    expect(
      hits.some((h) => Math.abs(h.point.x - 50) < 0.01 && Math.abs(h.point.y - 100) < 0.01),
    ).toBe(true);
  });
  test('smart guides include intersection + tangent near cursor', () => {
    const doc = docWith(rect('A', 0, 0, 100, 100), rect('B', 50, 50, 100, 100));
    const guides = smartGuidesComplete(doc, { x: 101, y: 49 }, 6);
    expect(guides.some((g) => g.kind === 'intersection' && g.point)).toBe(true);
    // Point just off the top edge line of A, beyond its corner: tangent.
    const tangent = smartGuidesComplete(doc, { x: 130, y: 2 }, 6);
    expect(tangent.some((g) => g.kind === 'tangent' && g.from && g.to)).toBe(true);
    expect(tangentHints(doc).length).toBeGreaterThan(0);
  });
  test('snap priority anchor > intersection > tangent, toggles honoured', () => {
    const doc = docWith(rect('A', 0, 0, 100, 100), rect('B', 50, 50, 100, 100));
    const hit = snapDrawingPointComplete(doc, { x: 102, y: 48 }, { tolerance: 6 });
    expect(hit.snappedTo).toBe('intersection');
    expect(hit.point.x).toBeCloseTo(100, 1);
    const off = snapDrawingPointComplete(
      doc,
      { x: 102, y: 48 },
      {
        tolerance: 6,
        snapToIntersection: false,
        snapToTangent: false,
        snapToPoint: false,
      },
    );
    expect(off.snappedTo).toBeNull();
    const tangent = snapDrawingPointComplete(doc, { x: 130, y: 2 }, { tolerance: 6 });
    expect(tangent.snappedTo).toBe('tangent');
    expect(tangent.point.y).toBeCloseTo(0, 5);
    const anchor = snapDrawingPointComplete(doc, { x: 51, y: 51 }, { tolerance: 6 });
    expect(anchor.snappedTo).toBe('anchor');
  });
});

describe('pencil stylus width + preview', () => {
  const pts = [
    { x: 0, y: 0 },
    { x: 50, y: 0 },
    { x: 100, y: 0 },
  ];
  test('pressure maps to width profile, mouse pressure = base', () => {
    const profile = pencilWidthPoints(pts, [0, 0.5, 1], 4, 100);
    expect(profile[0]).toEqual({ position: 0, width: 0.1 });
    expect(profile[1]!.width).toBeCloseTo(4, 5);
    expect(profile[2]!.width).toBeCloseTo(8, 5);
    expect(widthProfileAt(profile, 0.75, 4)).toBeCloseTo(6, 5);
    const mouse = pencilWidthPoints(pts, [0.5, 0.5, 0.5], 4, 100);
    expect(mouse.every((p) => Math.abs(p.width - 4) < 1e-9)).toBe(true);
  });
  test('variable width outline spans local half-widths', () => {
    const outline = variableWidthOutline(pts, pencilWidthPoints(pts, [1, 1, 1], 4), 4);
    const ys = outline.anchors.map((a) => a.point.y);
    expect(Math.max(...ys)).toBeCloseTo(4, 5);
    expect(Math.min(...ys)).toBeCloseTo(-4, 5);
    expect(outline.closed).toBe(true);
  });
  test('stroke preview: pencil outline + centreline, blob exact outline', () => {
    const preview = strokePreview('pencil', pts, { baseWidth: 4 }, [
      { pressure: 0 },
      { pressure: 0.5 },
      { pressure: 1 },
    ]);
    expect(preview.outlines.length).toBe(1);
    expect(preview.centreline).not.toBeNull();
    expect(preview.widthPoints.length).toBeGreaterThan(1);
    const blob = strokePreview('blob', pts, { brushSize: 20 }, [{ pressure: 0.5 }]);
    expect(blob.outlines[0]!.anchors.length).toBe(4);
    expect(strokePreview('pencil', [{ x: 0, y: 0 }]).outlines).toEqual([]);
  });
});

describe('free transform', () => {
  const bounds = { x: 0, y: 0, width: 100, height: 50 };
  test('handles cover corners + sides', () => {
    expect(freeTransformHandles(bounds).length).toBe(8);
  });
  test('corner scale, shift proportional, alt from centre, flip past edge', () => {
    const m = freeTransformMatrix(bounds, 'se', { x: 200, y: 50 });
    expect(applyMatrix(m, { x: 100, y: 50 })).toEqual({ x: 200, y: 50 });
    expect(applyMatrix(m, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    const prop = freeTransformMatrix(bounds, 'se', { x: 200, y: 60 }, { shift: true });
    expect(applyMatrix(prop, { x: 100, y: 50 }).y).toBeCloseTo(100, 5);
    const centred = freeTransformMatrix(bounds, 'se', { x: 150, y: 75 }, { alt: true });
    expect(applyMatrix(centred, { x: 50, y: 25 })).toEqual({ x: 50, y: 25 });
    const flip = freeTransformMatrix(bounds, 'e', { x: -50, y: 25 });
    expect(applyMatrix(flip, { x: 100, y: 25 }).x).toBeCloseTo(-50, 5);
  });
  test('rotate with 15 degree shift steps', () => {
    const m = freeTransformMatrix(bounds, 'rotate-se', { x: 25, y: 75 }, { shift: true });
    const rotated = applyMatrix(m, { x: 100, y: 50 });
    // 90° about centre (50,25): (100,50) -> (25,75)
    expect(rotated.x).toBeCloseTo(25, 4);
    expect(rotated.y).toBeCloseTo(75, 4);
  });
  test('ctrl side shears, ctrl corner distorts', () => {
    const shear = freeTransformMatrix(bounds, 'n', { x: 75, y: 0 }, { ctrl: true });
    expect(applyMatrix(shear, { x: 50, y: 0 }).x).toBeGreaterThan(50);
    expect(applyMatrix(shear, { x: 50, y: 50 }).x).toBeCloseTo(50, 4);
    const distort = freeTransformMatrix(bounds, 'se', { x: 150, y: 100 }, { ctrl: true });
    expect(applyMatrix(distort, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(applyMatrix(distort, { x: 100, y: 50 }).x).toBeGreaterThan(100);
  });
  test('nodes transform through document', () => {
    const node = rect('A', 0, 0, 100, 50);
    const doc = docWith(node);
    const result = freeTransformNodes(doc, [node.id], 'se', { x: 200, y: 100 });
    const moved = result.document.nodes[0]!;
    const xs = moved.kind === 'path' ? moved.subpaths[0]!.anchors.map((a) => a.point.x) : [];
    expect(Math.max(...xs)).toBeCloseTo(200, 4);
    expect(freeTransformNodes(doc, [], 'se', { x: 0, y: 0 }).document).toBe(doc);
  });
});
