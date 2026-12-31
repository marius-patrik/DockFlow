import { describe, expect, test } from 'bun:test';
import {
  addAnchorAtPoint,
  blobOutline,
  buildPenSubpath,
  constrainDrawingPoint,
  continuePenPath,
  convertAnchor,
  convertAnchorAtPoint,
  curvatureSubpath,
  defaultDrawingOptions,
  deleteAnchorAtPoint,
  editCurvaturePath,
  editPathWithPencil,
  erasePathSections,
  eraserStroke,
  findOpenEndpoint,
  insertWithDrawingMode,
  joinWithBrush,
  knifeCut,
  mergeBlob,
  normalizeDrawingOptions,
  pencilSubpath,
  smartGuides,
  smoothSubpaths,
  snapDrawingPoint,
  stylusNibFactor,
} from '@dockflow/plugin-vector/functions/illustrator/drawing';
import {
  createDocument,
  defaultAppearance,
  flattenSubpath,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';

const pathNode = (id: string, anchors: { x: number; y: number }[], closed = false): VectorNode => ({
  kind: 'path',
  id,
  name: id,
  subpaths: [{ closed, anchors: anchors.map((point) => ({ point })) }],
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
});
const rectNode = (id: string, x = 0, y = 0, w = 100, h = 100): VectorNode =>
  pathNode(
    id,
    [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ],
    true,
  );

describe('illustrator drawing (slice 14, parity §3)', () => {
  test('pen click corner, drag smooth, Alt breaks handles', () => {
    const sp = buildPenSubpath([
      { point: { x: 0, y: 0 } },
      { point: { x: 50, y: 0 }, handle: { x: 20, y: 10 } },
      { point: { x: 100, y: 0 }, handle: { x: 10, y: 0 }, breakHandles: true },
    ]);
    expect(sp.anchors[0]!.smooth).toBeUndefined();
    expect(sp.anchors[1]!.smooth).toBe(true);
    expect(sp.anchors[1]!.outHandle).toEqual({ x: 70, y: 10 });
    expect(sp.anchors[1]!.inHandle).toEqual({ x: 30, y: -10 });
    expect(sp.anchors[2]!.inHandle).toBeUndefined();
    expect(sp.anchors[2]!.outHandle).toEqual({ x: 110, y: 0 });
  });

  test('pen continues an open endpoint and closes on the start', () => {
    const doc = createDocument();
    const open = pathNode('p1', [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
    ]);
    doc.nodes = [open];
    const hit = findOpenEndpoint(doc, { x: 52, y: 1 }, 6);
    expect(hit?.nodeId).toBe('p1');
    expect(hit?.atStart).toBe(false);
    const continued = continuePenPath(open, 0, false, [{ point: { x: 50, y: 50 } }]);
    expect(continued.kind === 'path' && continued.subpaths[0]!.anchors.length).toBe(3);
    const closed = continuePenPath(continued, 0, false, [{ point: { x: 1, y: 1 } }]);
    expect(closed.kind === 'path' && closed.subpaths[0]!.closed).toBe(true);
    expect(closed.kind === 'path' && closed.subpaths[0]!.anchors.length).toBe(3);
  });

  test('convert anchor smooth to corner and back, drag breaks symmetry', () => {
    const smooth = {
      point: { x: 50, y: 0 },
      smooth: true,
      inHandle: { x: 30, y: 0 },
      outHandle: { x: 70, y: 0 },
    };
    expect(convertAnchor(smooth)).toEqual({ point: { x: 50, y: 0 } });
    const back = convertAnchor(
      { point: { x: 50, y: 0 } },
      { prev: { x: 0, y: 0 }, next: { x: 100, y: 0 } },
    );
    expect(back.smooth).toBe(true);
    expect(back.outHandle?.x).toBeGreaterThan(50);
    const broken = convertAnchor(smooth, {}, { x: 50, y: 40 });
    expect(broken.outHandle).toEqual({ x: 50, y: 40 });
    expect(broken.inHandle).toEqual({ x: 30, y: 0 });
    expect(broken.smooth).toBeUndefined();
  });

  test('add anchor preserves curve shape, delete reshapes', () => {
    const curve = buildPenSubpath([
      { point: { x: 0, y: 0 }, handle: { x: 30, y: -40 } },
      { point: { x: 100, y: 0 }, handle: { x: 30, y: 40 } },
    ]);
    const node: VectorNode = {
      kind: 'path',
      id: 'c',
      name: 'c',
      subpaths: [curve],
      appearance: defaultAppearance(),
      visible: true,
      locked: false,
    };
    const before = flattenSubpath(curve, 48);
    const added = addAnchorAtPoint(node, { x: 50, y: -30 }, 20);
    expect(added?.kind === 'path' && added.subpaths[0]!.anchors.length).toBe(3);
    if (added?.kind === 'path') {
      const after = flattenSubpath(added.subpaths[0]!, 48);
      const midBefore = before[Math.floor(before.length / 2)]!;
      const midAfter = after[Math.floor(after.length / 2)]!;
      expect(Math.hypot(midBefore.x - midAfter.x, midBefore.y - midAfter.y)).toBeLessThan(2);
    }
    const deleted = added && deleteAnchorAtPoint(added, { x: 50, y: -30 }, 20);
    expect(deleted?.kind === 'path' && deleted.subpaths[0]!.anchors.length).toBe(2);
    const converted = convertAnchorAtPoint(node, { x: 0, y: 0 }, undefined, 5);
    expect(converted?.kind === 'path' && converted.subpaths[0]!.anchors[0]!.smooth).toBeUndefined();
  });

  test('curvature fit, corner marks, edit move/add/remove', () => {
    const sp = curvatureSubpath(
      [
        { x: 0, y: 0 },
        { x: 50, y: -30 },
        { x: 100, y: 0 },
      ],
      [1],
    );
    expect(sp.anchors[1]!.smooth).toBeUndefined();
    const node: VectorNode = {
      kind: 'path',
      id: 'cv',
      name: 'cv',
      subpaths: [
        curvatureSubpath([
          { x: 0, y: 0 },
          { x: 50, y: -30 },
          { x: 100, y: 0 },
        ]),
      ],
      appearance: defaultAppearance(),
      visible: true,
      locked: false,
    };
    const moved = editCurvaturePath(node, 0, {
      action: 'move',
      anchorIndex: 1,
      to: { x: 50, y: 30 },
    });
    expect(moved?.kind === 'path' && moved.subpaths[0]!.anchors[1]!.point.y).toBe(30);
    const added = moved && editCurvaturePath(moved, 0, { action: 'add', point: { x: 75, y: 10 } });
    expect(added?.kind === 'path' && added.subpaths[0]!.anchors.length).toBe(4);
    const removed = added && editCurvaturePath(added, 0, { action: 'remove', anchorIndex: 1 });
    expect(removed?.kind === 'path' && removed.subpaths[0]!.anchors.length).toBe(3);
  });

  test('pencil fidelity/smoothness, close near start, edit selected in range', () => {
    const jitter = Array.from({ length: 40 }, (_, i) => ({
      x: i * 5,
      y: (i % 2 === 0 ? 6 : -6) + Math.sin(i / 5) * 10,
    }));
    const accurate = pencilSubpath(jitter, { fidelity: 100, smoothness: 0 });
    const smooth = pencilSubpath(jitter, { fidelity: 0, smoothness: 100 });
    expect(smooth.subpath.anchors.length).toBeLessThan(accurate.subpath.anchors.length);
    const loop = [
      { x: 0, y: 0 },
      { x: 80, y: 0 },
      { x: 80, y: 80 },
      { x: 2, y: 2 },
    ];
    expect(pencilSubpath(loop, {}).closed).toBe(true);
    const existing = pathNode('e', [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 100, y: 0 },
    ]);
    const edited = editPathWithPencil(existing, [{ x: 50, y: 20 }], 30);
    expect(edited?.kind === 'path' && edited.subpaths[0]!.anchors[1]!.point.y).toBeGreaterThan(10);
    expect(editPathWithPencil(existing, [{ x: 500, y: 500 }], 10)).toBeNull();
  });

  test('smooth tool relaxes anchors under the brush only', () => {
    const sp = {
      closed: false,
      anchors: [
        { point: { x: 0, y: 0 } },
        { point: { x: 50, y: 60 } },
        { point: { x: 100, y: 0 } },
        { point: { x: 300, y: 60 } },
        { point: { x: 350, y: 0 } },
      ],
    };
    const out = smoothSubpaths([sp], [{ x: 50, y: 60 }], 30, { smoothFidelity: 100 });
    const peak = out[0]!.anchors.find((a) => Math.abs(a.point.x - 50) < 25);
    expect(peak && peak.point.y).toBeLessThan(60);
  });

  test('path eraser removes brushed sections, join tool joins and closes', () => {
    const line = pathNode('l', [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
    ]);
    const erased = erasePathSections(line, [{ x: 100, y: 0 }], 20);
    expect(erased.length).toBe(1);
    expect(erased[0]!.kind === 'path' && erased[0]!.subpaths.length).toBe(2);

    const doc = createDocument();
    doc.nodes = [
      pathNode('a', [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
      ]),
      pathNode('b', [
        { x: 70, y: 0 },
        { x: 120, y: 0 },
      ]),
    ];
    const joined = joinWithBrush(
      doc,
      [
        { x: 50, y: 0 },
        { x: 70, y: 0 },
      ],
      10,
    );
    expect(joined.joinedIds.sort()).toEqual(['a', 'b']);
    expect(joined.document.nodes.length).toBe(1);
    const doc2 = createDocument();
    doc2.nodes = [
      pathNode('u', [
        { x: 0, y: 0 },
        { x: 50, y: 50 },
        { x: 100, y: 0 },
      ]),
    ];
    const closedJoin = joinWithBrush(
      doc2,
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      8,
    );
    const first = closedJoin.document.nodes[0]!;
    expect(first.kind === 'path' && first.subpaths[0]!.closed).toBe(true);
  });

  test('knife straight and freehand cuts split closed and open paths', () => {
    const rect = rectNode('r');
    const halves = knifeCut(
      rect,
      [
        { x: 50, y: -10 },
        { x: 50, y: 110 },
      ],
      true,
    );
    expect(halves.length).toBe(2);
    const free = knifeCut(rect, [
      { x: -10, y: 50 },
      { x: 50, y: 30 },
      { x: 110, y: 50 },
    ]);
    expect(free.length).toBe(2);
    const open = pathNode('o', [
      { x: 0, y: 50 },
      { x: 100, y: 50 },
    ]);
    const split = knifeCut(
      open,
      [
        { x: 50, y: 0 },
        { x: 50, y: 100 },
      ],
      true,
    );
    expect(split.length).toBe(2);
    expect(
      knifeCut(
        rect,
        [
          { x: 200, y: 0 },
          { x: 200, y: 100 },
        ],
        true,
      ).length,
    ).toBe(1);
  });

  test('blob outline nib maths, merge overlapping, eraser hole', () => {
    const outline = blobOutline(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      { brushSize: 40, brushRoundness: 100 },
    );
    const flat = flattenSubpath(outline, 8);
    const ys = flat.map((p) => p.y);
    expect(Math.max(...ys)).toBeGreaterThan(15);
    expect(Math.min(...ys)).toBeLessThan(-15);
    expect(stylusNibFactor({ pressureVariation: 100 }, { pressure: 0 })).toBeLessThan(0.2);
    expect(stylusNibFactor({ pressureVariation: 100 }, { pressure: 1 })).toBe(1);

    const doc = createDocument();
    doc.nodes = [rectNode('base')];
    const blob: VectorNode = {
      kind: 'path',
      id: 'blob',
      name: 'Blob',
      subpaths: [
        blobOutline(
          [
            { x: 50, y: 50 },
            { x: 90, y: 50 },
          ],
          { brushSize: 30 },
        ),
      ],
      appearance: defaultAppearance(),
      visible: true,
      locked: false,
    };
    const merged = mergeBlob(doc, blob);
    expect(merged.mergedInto).toBe('base');
    expect(merged.document.nodes.length).toBe(1);

    const erased = eraserStroke(doc, [{ x: 50, y: 50 }], { brushSize: 30 });
    const node = erased.nodes[0]!;
    expect(node.kind === 'path' && node.fillRule).toBe('evenodd');
    expect(node.kind === 'path' && node.subpaths.length).toBe(2);
  });

  test('drawing modes normal/behind/inside', () => {
    const doc = createDocument();
    doc.nodes = [rectNode('container'), rectNode('top', 200, 0)];
    const art = pathNode('art', [
      { x: 10, y: 10 },
      { x: 40, y: 40 },
    ]);
    expect(insertWithDrawingMode(doc, art, 'normal').document.nodes.at(-1)?.id).toBe('art');
    const behind = insertWithDrawingMode(doc, art, 'behind', 'top');
    expect(behind.document.nodes.map((n) => n.id)).toEqual(['container', 'art', 'top']);
    const inside = insertWithDrawingMode(doc, art, 'inside', 'container');
    const group = inside.document.nodes[0]!;
    expect(group.kind).toBe('group');
    expect(group.kind === 'group' && group.clip).toBe(true);
    expect(group.kind === 'group' && group.children.map((c) => c.id)).toEqual(['art', 'container']);
  });

  test('snap to point/grid/pixel/glyph, smart guides, constrain angle', () => {
    const doc = createDocument();
    doc.nodes = [rectNode('r')];
    expect(snapDrawingPoint(doc, { x: 2, y: 2 }, { snapToPoint: true }).snappedTo).toBe('anchor');
    expect(
      snapDrawingPoint(doc, { x: 49, y: 30 }, { snapToGrid: true, gridSpacing: 25 }).point.x,
    ).toBe(50);
    expect(snapDrawingPoint(doc, { x: 10.4, y: 10.6 }, { snapToPixel: true }).point).toEqual({
      x: 10,
      y: 11,
    });
    const guides = smartGuides(doc, { x: 51, y: 30 });
    expect(guides.some((g) => g.kind === 'centre')).toBe(true);
    const constrained = constrainDrawingPoint({ x: 0, y: 0 }, { x: 100, y: 10 }, true, 0);
    expect(Math.abs(constrained.y)).toBeLessThan(0.01);
    const rotated = constrainDrawingPoint({ x: 0, y: 0 }, { x: 100, y: 40 }, true, 30);
    expect(rotated.y).toBeGreaterThan(40);
  });

  test('options normalisation clamps junk', () => {
    const opts = normalizeDrawingOptions({ fidelity: 500, brushSize: -3, rubberBand: 'yes' });
    expect(opts.fidelity).toBe(100);
    expect(opts.brushSize).toBe(1);
    expect(opts.rubberBand).toBe(defaultDrawingOptions().rubberBand);
  });
});
