import { describe, expect, test } from 'bun:test';
import { closeGaps } from '../../../packages/client/src/lib/illustrator/close-gaps';
import { computeEdges } from '../../../packages/client/src/lib/illustrator/compute-edges';
import { computeFaces } from '../../../packages/client/src/lib/illustrator/compute-faces';
import { editShaperShape } from '../../../packages/client/src/lib/illustrator/edit-shaper-shape';
import { evaluateDocument } from '../../../packages/client/src/lib/illustrator/evaluate';
import { expandLivePaint } from '../../../packages/client/src/lib/illustrator/expand-live-paint';
import { livePaintHit } from '../../../packages/client/src/lib/illustrator/live-paint-hit';
import { makeLivePaint } from '../../../packages/client/src/lib/illustrator/make-live-paint';
import { makeShaperGroup } from '../../../packages/client/src/lib/illustrator/make-shaper-group';
import {
  createDocument,
  fillItem,
  normalizeDocument,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '../../../packages/client/src/lib/illustrator/model';
import { paintLivePaintEdge } from '../../../packages/client/src/lib/illustrator/paint-live-paint-edge';
import { paintLivePaintFace } from '../../../packages/client/src/lib/illustrator/paint-live-paint-face';
import type { ClipperLike } from '../../../packages/client/src/lib/illustrator/pathfinder';
import { pickPaintAt } from '../../../packages/client/src/lib/illustrator/pick-paint-at';
import { releaseLivePaint } from '../../../packages/client/src/lib/illustrator/release-live-paint';
import { resolveGap } from '../../../packages/client/src/lib/illustrator/resolve-gap';
import { setLivePaintGap } from '../../../packages/client/src/lib/illustrator/set-live-paint-gap';
import { shapeBuilder } from '../../../packages/client/src/lib/illustrator/shape-builder';
import { shaperScribble } from '../../../packages/client/src/lib/illustrator/shaper-scribble';

// Real Clipper2 WASM, same module the server router loads.
const clipperSpecifier: string = 'clipper2-wasm/dist/es/clipper2z.js';
const clipperModule = (await import(clipperSpecifier)) as {
  default: () => Promise<ClipperLike>;
};
const c = await clipperModule.default();

const rect = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
): VectorNode => ({
  kind: 'path',
  id,
  name: id,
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
  appearance: {
    items: [strokeItem(solidPaint('#111111')), fillItem(solidPaint(fill))],
    opacity: 1,
  },
  visible: true,
  locked: false,
});
const docWith = (...nodes: VectorNode[]): VectorDocument => ({
  ...createDocument(),
  nodes,
});
/** Two overlapping 100×100 squares offset by (50, 50): 3 faces. */
const overlapDoc = () =>
  docWith(rect('a', 0, 0, 100, 100, '#ff0000'), rect('b', 50, 50, 100, 100, '#0000ff'));

describe('illustrator live paint / shape builder / shaper (slice 15, parity §3)', () => {
  test('gap sizes resolve and closeGaps bridges near-closed paths', () => {
    expect(resolveGap('small')).toBe(3);
    expect(resolveGap('medium')).toBe(6);
    expect(resolveGap('large')).toBe(12);
    expect(resolveGap('custom', 9999)).toBe(500);
    const nearlyClosed = [
      {
        closed: false,
        anchors: [
          { point: { x: 0, y: 0 } },
          { point: { x: 100, y: 0 } },
          { point: { x: 100, y: 100 } },
          { point: { x: 0, y: 100 } },
          { point: { x: 0, y: 4 } },
        ],
      },
    ];
    expect(closeGaps(nearlyClosed, 6)[0]!.closed).toBe(true);
    expect(closeGaps(nearlyClosed, 1)[0]!.closed).toBe(false);
  });

  test('computeFaces divides overlaps; edges split at crossings', () => {
    const doc = overlapDoc();
    const faces = computeFaces(c, doc.nodes);
    expect(faces.length).toBe(3);
    const areas = faces.map((f) => Math.round(f.area)).sort((x, y) => x - y);
    expect(areas).toEqual([2500, 7500, 7500]);
    const edges = computeEdges(doc.nodes);
    // Each square's border is cut into sections by the other's border
    // (2 crossings per closed border, plus the start-vertex split).
    expect(edges.length).toBe(6);
    expect(edges.every((e) => e.stroke?.type === 'solid')).toBe(true);
  });

  test('make live paint, paint face + edge, hit test, evaluate', () => {
    const doc = overlapDoc();
    const { document: made, groupId } = makeLivePaint(c, doc, ['a', 'b']);
    expect(groupId).toBeTruthy();
    const group = made.nodes[0]!;
    expect(group.kind).toBe('group');
    if (group.kind !== 'group') throw new Error('group');
    expect(group.livePaint?.faces.length).toBe(3);
    // Overlap face carries the topmost fill (blue), a-only face red.
    const hit = livePaintHit(made, groupId as string, { x: 75, y: 75 }, 0);
    expect(hit.faceId).toBeTruthy();
    const painted = paintLivePaintFace(
      made,
      groupId as string,
      { point: { x: 75, y: 75 } },
      solidPaint('#00ff00'),
    );
    expect(painted.faceId).toBe(hit.faceId);
    const edgePainted = paintLivePaintEdge(
      painted.document,
      groupId as string,
      { point: { x: 50, y: 75 }, tolerance: 4 },
      solidPaint('#ff00ff'),
      4,
    );
    expect(edgePainted.edgeId).toBeTruthy();
    const evaluated = evaluateDocument(edgePainted.document);
    const fills = evaluated.flatMap((e) =>
      e.node.appearance.items
        .filter((i) => i.kind === 'fill' && i.paint.type === 'solid')
        .map((i) => (i.paint.type === 'solid' ? i.paint.color : '')),
    );
    expect(fills).toContain('#00ff00');
    expect(fills).toContain('#ff0000');
    const strokes = evaluated.flatMap((e) =>
      e.node.appearance.items
        .filter((i) => i.kind === 'stroke' && i.paint.type === 'solid')
        .map((i) => (i.paint.type === 'solid' ? i.paint.color : '')),
    );
    expect(strokes).toContain('#ff00ff');
    // Round-trip through normalize keeps the spec.
    const restored = normalizeDocument(JSON.parse(JSON.stringify(edgePainted.document)));
    const restoredGroup = restored.nodes[0]!;
    expect(restoredGroup.kind === 'group' && restoredGroup.livePaint?.faces.length).toBe(3);
  });

  test('gap option bridges a gapped outline into a paintable face', () => {
    const gapped: VectorNode = {
      kind: 'path',
      id: 'g',
      name: 'g',
      subpaths: [
        {
          closed: false,
          anchors: [
            { point: { x: 0, y: 0 } },
            { point: { x: 100, y: 0 } },
            { point: { x: 100, y: 100 } },
            { point: { x: 0, y: 100 } },
            { point: { x: 0, y: 8 } },
          ],
        },
      ],
      appearance: { items: [strokeItem(solidPaint('#111111'))], opacity: 1 },
      visible: true,
      locked: false,
    };
    const doc = docWith(gapped);
    const noGap = makeLivePaint(c, doc, ['g'], { gapSize: 'custom', gap: 0 });
    const withGap = makeLivePaint(c, doc, ['g'], { gapSize: 'large' });
    const facesOf = (d: VectorDocument) => {
      const g = d.nodes[0]!;
      return g.kind === 'group' ? (g.livePaint?.faces.length ?? 0) : 0;
    };
    expect(facesOf(noGap.document)).toBe(0);
    expect(facesOf(withGap.document)).toBe(1);
    // Switching gap options recomputes and keeps the group.
    const switched = setLivePaintGap(c, withGap.document, withGap.groupId as string, 'custom', 0);
    expect(facesOf(switched)).toBe(0);
  });

  test('expand merges adjacent same-fill faces; release restores sources', () => {
    const doc = overlapDoc();
    const { document: made, groupId } = makeLivePaint(c, doc, ['a', 'b']);
    const painted = paintLivePaintFace(
      made,
      groupId as string,
      { point: { x: 75, y: 75 } },
      solidPaint('#ff0000'),
    ).document;
    const expanded = expandLivePaint(c, painted, groupId as string, true);
    const faceNodes = expanded.document.nodes.filter((n) => n.name === 'Live Paint face');
    // Red a-only + red overlap merge into one; blue b-only stays.
    expect(faceNodes.length).toBe(2);
    const released = releaseLivePaint(made, groupId as string);
    expect(released.nodeIds).toEqual(['a', 'b']);
    expect(released.document.nodes.map((n) => n.id)).toEqual(['a', 'b']);
  });

  test('shape builder merges dragged faces with current fill; alt deletes', () => {
    const doc = overlapDoc();
    const merged = shapeBuilder(
      c,
      doc,
      ['a', 'b'],
      [
        { x: 25, y: 25 },
        { x: 75, y: 75 },
      ],
      { fill: solidPaint('#00aa00') },
    );
    expect(merged.mergedFaces).toBe(2);
    const shape = merged.document.nodes.find((n) => n.name === 'Shape Builder shape');
    expect(shape).toBeTruthy();
    const fill = shape?.appearance.items.find((i) => i.kind === 'fill');
    expect(fill?.paint.type === 'solid' && fill.paint.color).toBe('#00aa00');
    // Untouched b-only face remains as its own path.
    expect(merged.document.nodes.length).toBe(2);
    const deleted = shapeBuilder(c, doc, ['a', 'b'], [{ x: 75, y: 75 }], { mode: 'delete' });
    expect(deleted.mergedFaces).toBe(1);
    expect(deleted.document.nodes.length).toBe(2);
    expect(deleted.document.nodes.some((n) => n.name === 'Shape Builder shape')).toBe(false);
  });

  test('shape builder gap detection joins near faces; alt-pick reads fill', () => {
    const doc = docWith(
      rect('a', 0, 0, 100, 100, '#ff0000'),
      rect('b', 104, 0, 100, 100, '#0000ff'),
    );
    const noGap = shapeBuilder(c, doc, ['a', 'b'], [{ x: 50, y: 50 }], {});
    expect(noGap.mergedFaces).toBe(1);
    const withGap = shapeBuilder(c, doc, ['a', 'b'], [{ x: 50, y: 50 }], { gap: 6 });
    expect(withGap.mergedFaces).toBe(2);
    expect(pickPaintAt(doc, { x: 150, y: 50 })).toEqual({ type: 'solid', color: '#0000ff' });
    expect(pickPaintAt(doc, { x: 500, y: 500 })).toBeNull();
  }, 30_000);

  test('shaper scribble combines crossed shapes, deletes region in one', () => {
    const doc = overlapDoc();
    const { document: grouped, groupId } = makeShaperGroup(doc, ['a', 'b']);
    const combined = shaperScribble(c, grouped, groupId as string, [
      { x: 25, y: 25 },
      { x: 75, y: 75 },
      { x: 125, y: 125 },
    ]);
    expect(combined.action).toBe('combine');
    const group = combined.document.nodes[0]!;
    expect(group.kind === 'group' && group.children.length).toBe(1);

    const single = makeShaperGroup(docWith(rect('a', 0, 0, 200, 100, '#ff0000')), ['a']);
    const deleted = shaperScribble(
      c,
      single.document,
      single.groupId as string,
      [
        { x: 100, y: -10 },
        { x: 100, y: 110 },
      ],
      20,
    );
    expect(deleted.action).toBe('delete');
    const after = deleted.document.nodes[0]!;
    // Ribbon cut splits the rect into two pieces.
    expect(after.kind === 'group' && after.children.length).toBe(2);
  });

  test('edit recognised shaper shape: move, resize, recolour', () => {
    const doc = docWith(rect('a', 0, 0, 100, 100, '#ff0000'));
    const { document: grouped, groupId } = makeShaperGroup(doc, ['a']);
    const edited = editShaperShape(grouped, groupId as string, 'a', {
      dx: 10,
      scale: 2,
      fill: solidPaint('#123456'),
    });
    const group = edited.nodes[0]!;
    if (group.kind !== 'group') throw new Error('group');
    const child = group.children[0]!;
    const fill = child.appearance.items.find((i) => i.kind === 'fill');
    expect(fill?.paint.type === 'solid' && fill.paint.color).toBe('#123456');
    if (child.kind === 'path') {
      const xs = child.subpaths[0]!.anchors.map((a) => a.point.x);
      // Centre 50 scaled ×2 then +10: 0→-40, 100→160.
      expect(Math.min(...xs)).toBeCloseTo(-40);
      expect(Math.max(...xs)).toBeCloseTo(160);
    } else throw new Error('path');
  });
});
