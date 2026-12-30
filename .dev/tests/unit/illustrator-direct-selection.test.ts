import { describe, expect, test } from 'bun:test';
import { boundingBoxHit } from '@dockflow/plugin-vector/functions/illustrator/bounding-box-hit';
import { boundsMovingPoints } from '@dockflow/plugin-vector/functions/illustrator/bounds-moving-points';
import { directHitTest } from '@dockflow/plugin-vector/functions/illustrator/direct-hit-test';
import { hoverAnchor } from '@dockflow/plugin-vector/functions/illustrator/hover-anchor';
import {
  createDocument,
  defaultAppearance,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveAnchors } from '@dockflow/plugin-vector/functions/illustrator/move-anchors';
import { moveDirectionHandle } from '@dockflow/plugin-vector/functions/illustrator/move-direction-handle';
import { moveSegment } from '@dockflow/plugin-vector/functions/illustrator/move-segment';
import { selectionOverlay } from '@dockflow/plugin-vector/functions/illustrator/selection-overlay';
import { snappedMoveDelta } from '@dockflow/plugin-vector/functions/illustrator/snapped-move-delta';
import { toggleAnchorRefs } from '@dockflow/plugin-vector/functions/illustrator/toggle-anchor-refs';

const curve = (id: string, dx = 0, dy = 0): VectorNode => ({
  kind: 'path',
  id,
  name: id,
  subpaths: [
    {
      closed: false,
      anchors: [
        { point: { x: dx, y: dy }, outHandle: { x: dx + 40, y: dy } },
        {
          point: { x: dx + 100, y: dy },
          inHandle: { x: dx + 60, y: dy },
          outHandle: { x: dx + 140, y: dy },
          smooth: true,
        },
        { point: { x: dx + 200, y: dy }, inHandle: { x: dx + 160, y: dy } },
      ],
    },
  ],
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
  layerId: 'layer-1',
});

function fixture(): VectorDocument {
  const doc = createDocument('Direct');
  doc.nodes = [
    curve('curve'),
    curve('target', 400, 300),
    { ...curve('locked', 0, 400), locked: true },
  ];
  return doc;
}

describe('direct hit testing', () => {
  test('anchor beats segment, handles hit, segment hits the curve', () => {
    const doc = fixture();
    expect(directHitTest(doc, { x: 101, y: 1 }, 6)?.kind).toBe('anchor');
    expect(directHitTest(doc, { x: 101, y: 1 }, 6)?.ref).toEqual({
      nodeId: 'curve',
      subpath: 0,
      anchor: 1,
    });
    expect(directHitTest(doc, { x: 140, y: 0 }, 6)?.kind).toBe('handle-out');
    expect(directHitTest(doc, { x: 60, y: 0 }, 6)?.kind).toBe('handle-in');
    const segment = directHitTest(doc, { x: 50, y: 2 }, 6);
    expect(segment?.kind).toBe('segment');
    expect(segment?.ref.anchor).toBe(0);
    expect(directHitTest(doc, { x: 50, y: 80 }, 6)).toBeNull();
    // Locked artwork is not direct-selectable.
    expect(directHitTest(doc, { x: 100, y: 400 }, 6)).toBeNull();
  });

  test('hover anchor honours the preference', () => {
    const doc = fixture();
    expect(hoverAnchor(doc, { x: 100, y: 0 }, 6)?.anchor).toBe(1);
    doc.viewPrefs.highlightAnchorsOnHover = false;
    expect(hoverAnchor(doc, { x: 100, y: 0 }, 6)).toBeNull();
  });

  test('shift toggling adds and removes anchor refs', () => {
    const a = { nodeId: 'curve', subpath: 0, anchor: 0 };
    const b = { nodeId: 'curve', subpath: 0, anchor: 1 };
    expect(toggleAnchorRefs([a], [b])).toEqual([a, b]);
    expect(toggleAnchorRefs([a, b], [a])).toEqual([b]);
    expect(toggleAnchorRefs([], [a, a])).toEqual([a]);
  });
});

describe('direct editing', () => {
  test('smooth handle drag mirrors the opposite handle; Alt breaks it', () => {
    const doc = fixture();
    const ref = { nodeId: 'curve', subpath: 0, anchor: 1 };
    const moved = moveDirectionHandle(doc, ref, 'out', { x: 100, y: 40 });
    const anchor = (moved.nodes[0] as Extract<VectorNode, { kind: 'path' }>).subpaths[0]!
      .anchors[1]!;
    expect(anchor.outHandle).toEqual({ x: 100, y: 40 });
    // Opposite handle reflects through the anchor, keeping its length 40.
    expect(anchor.inHandle?.x).toBeCloseTo(100);
    expect(anchor.inHandle?.y).toBeCloseTo(-40);
    expect(anchor.smooth).toBe(true);
    const broken = moveDirectionHandle(doc, ref, 'out', { x: 100, y: 40 }, { breakHandles: true });
    const brokenAnchor = (broken.nodes[0] as Extract<VectorNode, { kind: 'path' }>).subpaths[0]!
      .anchors[1]!;
    expect(brokenAnchor.inHandle).toEqual({ x: 60, y: 0 });
    expect(brokenAnchor.smooth).toBe(false);
  });

  test('segment drag moves both endpoints and handles', () => {
    const doc = fixture();
    const moved = moveSegment(doc, { nodeId: 'curve', subpath: 0, anchor: 0 }, 10, 20);
    const anchors = (moved.nodes[0] as Extract<VectorNode, { kind: 'path' }>).subpaths[0]!.anchors;
    expect(anchors[0]!.point).toEqual({ x: 10, y: 20 });
    expect(anchors[0]!.outHandle).toEqual({ x: 50, y: 20 });
    expect(anchors[1]!.point).toEqual({ x: 110, y: 20 });
    expect(anchors[2]!.point).toEqual({ x: 200, y: 0 });
  });

  test('anchor drag via moveAnchors keeps handles attached', () => {
    const doc = fixture();
    const moved = moveAnchors(doc, [{ nodeId: 'curve', subpath: 0, anchor: 1 }], 5, -5);
    const anchor = (moved.nodes[0] as Extract<VectorNode, { kind: 'path' }>).subpaths[0]!
      .anchors[1]!;
    expect(anchor.point).toEqual({ x: 105, y: -5 });
    expect(anchor.inHandle).toEqual({ x: 65, y: -5 });
    expect(anchor.outHandle).toEqual({ x: 145, y: -5 });
  });
});

describe('selection overlay + bounding box', () => {
  test('overlay carries handles, rotate zones, anchor states, highlights', () => {
    const doc = fixture();
    const overlay = selectionOverlay(
      doc,
      ['curve'],
      [
        { nodeId: 'curve', subpath: 0, anchor: 0 },
        { nodeId: 'curve', subpath: 0, anchor: 1 },
      ],
    );
    expect(overlay.bounds).not.toBeNull();
    expect(overlay.handles).toHaveLength(8);
    expect(overlay.rotateZones).toHaveLength(4);
    expect(overlay.anchors.map((a) => a.selected)).toEqual([true, true, false]);
    // Handle lines only for selected anchors: out of 0, in+out of 1.
    expect(overlay.handleLines).toHaveLength(3);
    expect(overlay.segments[0]).toMatchObject({ highlighted: true, bothEnds: true });
    expect(overlay.segments[1]).toMatchObject({ highlighted: true, bothEnds: false });
  });

  test('bounding box hit: handle, rotate zone outside corner, miss', () => {
    const bounds = { x: 100, y: 100, width: 200, height: 100 };
    expect(boundingBoxHit(bounds, { x: 300, y: 200 }, 6)).toBe('se');
    expect(boundingBoxHit(bounds, { x: 200, y: 100 }, 6)).toBe('n');
    expect(boundingBoxHit(bounds, { x: 312, y: 212 }, 6)).toBe('rotate');
    expect(boundingBoxHit(bounds, { x: 200, y: 150 }, 6)).toBeNull();
    expect(boundsMovingPoints(bounds)).toHaveLength(9);
  });
});

describe('smart-snapped drag', () => {
  test('moving point snaps onto a target anchor and adjusts the delta', () => {
    const doc = fixture();
    // Drag curve's first anchor (0,0) by (397,297): lands 3,3 short of
    // target's first anchor (400,300) — snap should close the gap.
    const result = snappedMoveDelta(doc, [{ x: 0, y: 0 }], { x: 397, y: 297 }, 8, ['curve']);
    expect(result.snap?.kind).toBe('anchor');
    expect(result.delta).toEqual({ x: 400, y: 300 });
    const far = snappedMoveDelta(doc, [{ x: 0, y: 0 }], { x: 10, y: 500 }, 8, ['curve']);
    expect(far.snap).toBeNull();
    expect(far.delta).toEqual({ x: 10, y: 500 });
  });
});
