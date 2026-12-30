import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  convertSpineAnchor,
  deleteSpineAnchor,
  hitTestSpine,
  insertSpineAnchor,
  insertSpineAnchorAtPoint,
  materialiseSpine,
  moveSpineAnchor,
  moveSpineHandle,
  nudgeSpineAnchor,
  sampleSpine,
  spineAnchors,
  spineOverlay,
} from '../../../plugins/vector/functions/illustrator/blend-spine-edit';
import type { BlendSpec } from '../../../plugins/vector/functions/illustrator/model';
const base: BlendSpec = {
  spacing: 'specified-steps',
  steps: 5,
  distance: 10,
  orientation: 'path',
};

const curved: BlendSpec = {
  ...base,
  spine: [
    {
      closed: false,
      anchors: [
        { point: { x: 0, y: 0 }, outHandle: { x: 40, y: 0 } },
        {
          point: { x: 100, y: 60 },
          inHandle: { x: 60, y: 60 },
          outHandle: { x: 140, y: 60 },
          smooth: true,
        },
        { point: { x: 200, y: 0 }, inHandle: { x: 160, y: 0 } },
      ],
    },
  ],
};

const unwrap = (result: ReturnType<typeof moveSpineAnchor>): BlendSpec => {
  if (!result.ok) throw new Error(result.reason);
  return result.spec;
};

describe('blend spine on-canvas editing', () => {
  test('materialiseSpine turns the implicit centre line into editable anchors', () => {
    const spec = materialiseSpine(base, { x: 10, y: 20 }, { x: 110, y: 20 });
    expect(spineAnchors(spec).map((a) => a.point)).toEqual([
      { x: 10, y: 20 },
      { x: 110, y: 20 },
    ]);
    // Existing custom spine is kept as-is.
    expect(materialiseSpine(curved, { x: 0, y: 0 }, { x: 1, y: 1 })).toBe(curved);
  });

  test('overlay reports anchor roles, handles and a sampled polyline', () => {
    const overlay = spineOverlay(curved);
    expect(overlay.implicit).toBe(false);
    expect(overlay.anchors.map((a) => a.role)).toEqual(['start', 'interior', 'end']);
    expect(overlay.anchors[1]?.smooth).toBe(true);
    expect(overlay.anchors[1]?.inHandle).toEqual({ x: 60, y: 60 });
    expect(overlay.anchors[0]?.inHandle).toBeNull();
    expect(overlay.polyline[0]).toEqual({ x: 0, y: 0 });
    expect(overlay.polyline.at(-1)).toEqual({ x: 200, y: 0 });
    expect(overlay.polyline.length).toBe(49);
    expect(spineOverlay(base).implicit).toBe(true);
  });

  test('hit test prefers handles, then anchors, then the curve', () => {
    expect(hitTestSpine(curved, { x: 141, y: 59 })).toMatchObject({
      kind: 'handle',
      index: 1,
      side: 'out',
    });
    expect(hitTestSpine(curved, { x: 102, y: 61 })).toMatchObject({
      kind: 'anchor',
      index: 1,
    });
    const onCurve = sampleSpine(curved, 24)[12];
    if (!onCurve) throw new Error('sample missing');
    const segmentHit = hitTestSpine(curved, onCurve);
    expect(segmentHit?.kind).toBe('segment');
    if (segmentHit?.kind === 'segment') {
      expect(segmentHit.index).toBe(0);
      expect(segmentHit.t).toBeCloseTo(0.5, 2);
      expect(segmentHit.distance).toBeLessThan(0.5);
    }
    expect(hitTestSpine(curved, { x: 100, y: 500 })).toBeNull();
  });

  test('dragging an anchor carries its handles by the same delta', () => {
    const spec = unwrap(moveSpineAnchor(curved, 1, { x: 110, y: 80 }));
    const anchor = spineAnchors(spec)[1];
    expect(anchor?.point).toEqual({ x: 110, y: 80 });
    expect(anchor?.inHandle).toEqual({ x: 70, y: 80 });
    expect(anchor?.outHandle).toEqual({ x: 150, y: 80 });
    // Neighbours untouched; original spec not mutated.
    expect(spineAnchors(spec)[0]?.point).toEqual({ x: 0, y: 0 });
    expect(spineAnchors(curved)[1]?.point).toEqual({ x: 100, y: 60 });
  });

  test('dragging a smooth handle keeps the opposite handle collinear at its length', () => {
    const spec = unwrap(moveSpineHandle(curved, 1, 'out', { x: 100, y: 110 }));
    const anchor = spineAnchors(spec)[1];
    expect(anchor?.outHandle).toEqual({ x: 100, y: 110 });
    // Opposite handle: same 40-unit length, straight through the anchor.
    expect(anchor?.inHandle?.x).toBeCloseTo(100, 6);
    expect(anchor?.inHandle?.y).toBeCloseTo(20, 6);
  });

  test('dragging a corner handle leaves the other side alone', () => {
    const corner: BlendSpec = {
      ...base,
      spine: [
        {
          closed: false,
          anchors: [
            { point: { x: 0, y: 0 } },
            {
              point: { x: 50, y: 50 },
              inHandle: { x: 20, y: 50 },
              outHandle: { x: 80, y: 50 },
            },
            { point: { x: 100, y: 0 } },
          ],
        },
      ],
    };
    const spec = unwrap(moveSpineHandle(corner, 1, 'out', { x: 50, y: 90 }));
    expect(spineAnchors(spec)[1]?.inHandle).toEqual({ x: 20, y: 50 });
    expect(spineAnchors(spec)[1]?.outHandle).toEqual({ x: 50, y: 90 });
  });

  test('inserting an anchor splits the segment without changing the curve', () => {
    const before = sampleSpine(curved, 40);
    const spec = unwrap(insertSpineAnchor(curved, 0, 0.5));
    expect(spineAnchors(spec)).toHaveLength(4);
    expect(spineAnchors(spec)[1]?.smooth).toBe(true);
    // Every pre-insert sample still lies on the post-insert curve.
    const after = sampleSpine(spec, 80);
    for (const point of before) {
      const nearest = Math.min(
        ...after.map((p) => Math.hypot(p.x - point.x, p.y - point.y)),
      );
      expect(nearest).toBeLessThan(1.5);
    }
    // Endpoints of the split segment are preserved.
    expect(spineAnchors(spec)[0]?.point).toEqual({ x: 0, y: 0 });
    expect(spineAnchors(spec)[2]?.point).toEqual({ x: 100, y: 60 });
  });

  test('click-to-add inserts on the nearest segment', () => {
    const onCurve = sampleSpine(curved, 24)[36];
    if (!onCurve) throw new Error('sample missing');
    const spec = unwrap(insertSpineAnchorAtPoint(curved, onCurve));
    expect(spineAnchors(spec)).toHaveLength(4);
    const inserted = spineAnchors(spec)[2];
    expect(inserted?.point.x).toBeCloseTo(onCurve.x, 0);
    expect(inserted?.point.y).toBeCloseTo(onCurve.y, 0);
  });

  test('delete removes an interior anchor and keeps endpoints', () => {
    const spec = unwrap(deleteSpineAnchor(curved, 1));
    expect(spineAnchors(spec).map((a) => a.point)).toEqual([
      { x: 0, y: 0 },
      { x: 200, y: 0 },
    ]);
    const refused = deleteSpineAnchor(spec, 0);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.reason).toContain('at least two');
  });

  test('convert smooth derives collinear handles; convert corner removes them', () => {
    const straight: BlendSpec = {
      ...base,
      spine: [
        {
          closed: false,
          anchors: [
            { point: { x: 0, y: 0 } },
            { point: { x: 90, y: 0 } },
            { point: { x: 180, y: 90 } },
          ],
        },
      ],
    };
    const smooth = unwrap(convertSpineAnchor(straight, 1, 'smooth'));
    const anchor = spineAnchors(smooth)[1];
    expect(anchor?.smooth).toBe(true);
    // Handles collinear with the neighbour direction (45° here is wrong:
    // prev->next is (180,90), so handles lie on that line through (90,0)).
    const inVec = {
      x: (anchor?.inHandle?.x ?? 0) - 90,
      y: (anchor?.inHandle?.y ?? 0) - 0,
    };
    const outVec = {
      x: (anchor?.outHandle?.x ?? 0) - 90,
      y: (anchor?.outHandle?.y ?? 0) - 0,
    };
    expect(inVec.x * outVec.y - inVec.y * outVec.x).toBeCloseTo(0, 6);
    expect(Math.sign(inVec.x)).toBe(-Math.sign(outVec.x));

    const corner = unwrap(convertSpineAnchor(smooth, 1, 'corner'));
    expect(spineAnchors(corner)[1]?.smooth).toBe(false);
    expect(spineAnchors(corner)[1]?.inHandle).toBeUndefined();
    expect(spineAnchors(corner)[1]?.outHandle).toBeUndefined();
  });

  test('nudge moves the selected anchor by the keyboard delta', () => {
    const spec = unwrap(nudgeSpineAnchor(curved, 2, -5, 10));
    expect(spineAnchors(spec)[2]?.point).toEqual({ x: 195, y: 10 });
    expect(spineAnchors(spec)[2]?.inHandle).toEqual({ x: 155, y: 10 });
  });
});
