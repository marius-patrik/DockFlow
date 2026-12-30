import { describe, expect, test } from 'bun:test';
import { moveInk } from '@dockflow/plugin-document/functions/move-ink';
import { replayDurationMs } from '@dockflow/plugin-document/functions/replay-duration-ms';
import { inkBounds } from '../../../packages/client/src/lib/ink-bounds';
import { isInk } from '../../../packages/client/src/lib/is-ink';
import { lassoSelectIds } from '../../../packages/client/src/lib/lasso-select-ids';
import { makeInkShape } from '../../../packages/client/src/lib/make-ink-shape';
import { pointErase } from '../../../packages/client/src/lib/point-erase';
import { replayPointsAt } from '../../../packages/client/src/lib/replay-points-at';
import { resizeInk } from '../../../packages/client/src/lib/resize-ink';
import { rulerSnap } from '../../../packages/client/src/lib/ruler-snap';
import { simplifyInk } from '../../../packages/client/src/lib/simplify-ink';
import { strokeEraseIds } from '../../../packages/client/src/lib/stroke-erase-ids';
import { strokeLengthIn } from '../../../packages/client/src/lib/stroke-length-in';
import { type InkPoint, PEN_PRESETS } from '../../../plugins/slide/functions/slide-ink';
import { makeSlideShape } from '../../../plugins/slide/functions/slide-model';

const pt = (x: number, y: number, t = 0): InkPoint => ({
  x,
  y,
  pressure: 0.5,
  tiltX: 0,
  tiltY: 0,
  t,
});
const pen = PEN_PRESETS[0] as (typeof PEN_PRESETS)[number];

describe('slide ink (slice 11 port)', () => {
  test('makeInkShape bounds, tool, and isInk', () => {
    const shape = makeInkShape([pt(1, 1), pt(2, 1.5), pt(3, 1)], pen);
    expect(isInk(shape)).toBe(true);
    expect(shape.kind).toBe('ink');
    expect(shape.x).toBe(1);
    expect(shape.w).toBe(2);
    expect(isInk(makeSlideShape({ kind: 'rect' }))).toBe(false);
    expect(inkBounds([])).toEqual({ x: 0, y: 0, w: 0.1, h: 0.1 });
  });

  test('simplify drops collinear points, keeps endpoints', () => {
    const points = [pt(0, 0), pt(1, 0), pt(2, 0), pt(3, 1)];
    const simplified = simplifyInk(points);
    expect(simplified[0]).toEqual(points[0]);
    expect(simplified[simplified.length - 1]).toEqual(points[3]);
    expect(simplified.length).toBeLessThan(points.length);
    expect(strokeLengthIn([pt(0, 0), pt(3, 4)])).toBe(5);
  });

  test('stroke eraser only touches nearby ink', () => {
    const near = makeInkShape([pt(0, 0), pt(2, 0)], pen);
    const far = makeInkShape([pt(0, 5), pt(2, 5)], pen);
    const rect = makeSlideShape({ kind: 'rect', x: 0, y: 0 });
    expect(strokeEraseIds([near, far, rect], 1, 0.05)).toEqual([near.id]);
  });

  test('point eraser splits a stroke into surviving runs', () => {
    const shape = makeInkShape([pt(0, 0), pt(1, 0.4), pt(2, 0), pt(3, 0.4), pt(4, 0)], pen);
    const runs = pointErase(shape, 2, 0, 0.5);
    expect(runs.length).toBe(2);
    expect(runs[0]?.inkPoints.map((p) => p.x)).toEqual([0, 1]);
    expect(runs[1]?.inkPoints.map((p) => p.x)).toEqual([3, 4]);
    expect(pointErase(shape, 9, 9)).toEqual([shape]);
  });

  test('lasso selects ink inside the loop only', () => {
    const inside = makeInkShape([pt(1, 1), pt(1.5, 1.5)], pen);
    const outside = makeInkShape([pt(8, 8), pt(9, 9)], pen);
    const loop = [pt(0, 0), pt(3, 0), pt(3, 3), pt(0, 3)];
    expect(lassoSelectIds([inside, outside], loop)).toEqual([inside.id]);
    expect(lassoSelectIds([inside], [pt(0, 0), pt(1, 1)])).toEqual([]);
  });

  test('move/resize keep points and bounds in sync', () => {
    const shape = makeInkShape([pt(1, 1), pt(3, 2)], pen);
    const moved = moveInk(shape, 0.5, -0.5);
    expect(moved.x).toBe(1.5);
    expect(moved.inkPoints[0]?.y).toBe(0.5);
    const resized = resizeInk(shape, 4, 2);
    expect(resized.w).toBe(4);
    expect(resized.h).toBe(2);
  });

  test('ruler snaps to 15 degree steps; replay honours timestamps', () => {
    const snapped = rulerSnap(pt(0, 0), pt(1, 0.1));
    expect(snapped.angleDeg % 15).toBe(0);
    const shape = makeInkShape([pt(0, 0, 0), pt(1, 0.5, 100), pt(2, 0, 300)], pen);
    expect(replayDurationMs([shape])).toBe(300);
    expect(replayPointsAt(shape, 150).length).toBe(2);
    expect(replayPointsAt(shape, 0).length).toBe(1);
  });
});
