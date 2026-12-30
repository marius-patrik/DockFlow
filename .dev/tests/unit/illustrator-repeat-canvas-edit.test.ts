import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  defaultRepeat,
  repeatTransforms,
} from '../../../plugins/vector/functions/illustrator/containers';
import type { RepeatSpec } from '../../../plugins/vector/functions/illustrator/model';
import { applyMatrix } from '../../../plugins/vector/functions/illustrator/path-ops';
import {
  dragRepeatHandle,
  hitTestRepeatHandle,
  MAX_REPEAT_COUNT,
  nudgeRepeatHandle,
  reflectAcrossRepeatAxis,
  repeatCanvasHandles,
  repeatInstanceCount,
  repeatInstances,
  repeatOverlay,
  validateRepeatSpec,
} from '../../../plugins/vector/functions/illustrator/repeat-canvas-edit';
const bounds = { x: 0, y: 0, width: 100, height: 50 };
const centre = { x: 50, y: 25 };
const radial: RepeatSpec = { ...defaultRepeat('radial'), count: 8, radius: 80, angle: 360 };
const grid: RepeatSpec = {
  ...defaultRepeat('grid'),
  rows: 3,
  columns: 4,
  spacingX: 24,
  spacingY: 10,
};
const mirror: RepeatSpec = { ...defaultRepeat('mirror'), angle: 90, mirrorOffset: 20 };

const specOf = (result: ReturnType<typeof dragRepeatHandle>): RepeatSpec => {
  if (!result.ok) throw new Error(`expected ok, got refusal ${result.refusal}`);
  return result.spec;
};

describe('repeat overlay geometry', () => {
  test('radial handles cover radius, sweep angle and count', () => {
    const handles = repeatCanvasHandles(radial, bounds);
    expect(handles.map((h) => h.role)).toEqual(['radius', 'angle', 'count']);
    expect(handles[0]?.point).toEqual({ x: 130, y: 25 });
    // Full 360° sweep: angle handle back at east, value reported as 360.
    expect(handles[1]?.point.x).toBeCloseTo(130);
    expect(handles[1]?.value).toBe(360);
    expect(handles[2]?.value).toBe(8);
  });

  test('grid handles cover spacing plus rows/columns extent', () => {
    const handles = repeatCanvasHandles(grid, bounds);
    expect(handles.map((h) => h.role)).toEqual(['spacing-x', 'spacing-y', 'columns', 'rows']);
    // Extent: 4*100 + 3*24 = 472 wide, 3*50 + 2*10 = 170 tall.
    expect(handles[2]?.point).toEqual({ x: 472, y: 25 });
    expect(handles[3]?.point).toEqual({ x: 50, y: 170 });
    const overlay = repeatOverlay(grid, bounds);
    expect(overlay.guide.kind).toBe('grid-extent');
    if (overlay.guide.kind === 'grid-extent') {
      expect(overlay.guide.rect).toEqual({ x: 0, y: 0, width: 472, height: 170 });
      expect(overlay.guide.columnLines).toHaveLength(3);
      expect(overlay.guide.rowLines).toHaveLength(2);
    }
    expect(overlay.instances).toHaveLength(12);
    expect(overlay.refusal).toBeNull();
  });

  test('mirror axis guide is offset along the axis normal', () => {
    const overlay = repeatOverlay(mirror, bounds);
    expect(overlay.guide.kind).toBe('mirror-axis');
    if (overlay.guide.kind === 'mirror-axis') {
      // Angle 90°: axis runs vertically, normal points west, so a +20
      // offset puts the axis at x = 50 - 20 = 30.
      expect(overlay.guide.axisPoint.x).toBeCloseTo(30);
      expect(overlay.guide.axisPoint.y).toBeCloseTo(25);
      expect(overlay.guide.from.x).toBeCloseTo(30);
      expect(overlay.guide.to.x).toBeCloseTo(30);
    }
    const handles = repeatCanvasHandles(mirror, bounds);
    expect(handles.map((h) => h.role)).toEqual(['offset', 'axis']);
    expect(handles[0]?.point.x).toBeCloseTo(30);
  });

  test('hit test grabs the nearest handle within tolerance only', () => {
    expect(hitTestRepeatHandle(radial, bounds, { x: 132, y: 27 })?.role).toBe('radius');
    expect(hitTestRepeatHandle(radial, bounds, { x: 400, y: 400 })).toBeNull();
    expect(hitTestRepeatHandle(radial, bounds, { x: Number.NaN, y: 0 })).toBeNull();
    expect(hitTestRepeatHandle(grid, bounds, { x: 472, y: 25 })?.role).toBe('columns');
  });
});

describe('repeat instances match evaluation', () => {
  test('instance centres equal repeatTransforms applied to the centre', () => {
    for (const spec of [radial, { ...radial, angle: 180, count: 5 }, grid, mirror]) {
      const matrices = repeatTransforms(spec, bounds);
      const { instances, truncated } = repeatInstances(spec, bounds);
      expect(truncated).toBe(false);
      expect(instances).toHaveLength(matrices.length);
      instances.forEach((instance, i) => {
        const expected = applyMatrix(matrices[i]!, centre);
        expect(instance.centre.x).toBeCloseTo(expected.x);
        expect(instance.centre.y).toBeCloseTo(expected.y);
      });
    }
  });

  test('mirror offset actually moves the reflected instance', () => {
    const atZero = repeatInstances({ ...mirror, mirrorOffset: 0 }, bounds).instances[1];
    const atTwenty = repeatInstances(mirror, bounds).instances[1];
    // Axis x=50 reflects centre 50 -> 50; axis x=30 reflects 50 -> 10.
    expect(atZero?.centre.x).toBeCloseTo(50);
    expect(atTwenty?.centre.x).toBeCloseTo(10);
    expect(reflectAcrossRepeatAxis(mirror, bounds, centre).x).toBeCloseTo(10);
  });

  test('radius 0 radial rotates in place', () => {
    const { instances } = repeatInstances({ ...radial, radius: 0 }, bounds);
    for (const instance of instances) {
      expect(instance.centre).toEqual(centre);
    }
    expect(instances[2]?.angle).toBeCloseTo(90);
  });

  test('instance enumeration caps and reports truncation', () => {
    const huge = { ...grid, rows: 500, columns: 500 };
    const { instances, truncated } = repeatInstances(huge, bounds);
    expect(instances).toHaveLength(10000);
    expect(truncated).toBe(true);
    expect(repeatInstanceCount(huge)).toBe(250000);
  });
});

describe('repeat handle drags', () => {
  test('dragging a handle to its own position is the identity', () => {
    for (const spec of [radial, { ...radial, angle: 180 }, grid, mirror]) {
      for (const handle of repeatCanvasHandles(spec, bounds)) {
        const next = specOf(dragRepeatHandle(spec, bounds, handle.id, handle.point));
        expect(next).toEqual(spec);
      }
    }
  });

  test('count drag steps along its track and clamps', () => {
    const handle = repeatCanvasHandles(radial, bounds).find((h) => h.role === 'count')!;
    expect(
      specOf(dragRepeatHandle(radial, bounds, 'count', { x: handle.point.x + 24, y: 0 })).count,
    ).toBe(10);
    expect(specOf(dragRepeatHandle(radial, bounds, 'count', { x: -500, y: 0 })).count).toBe(1);
    expect(specOf(dragRepeatHandle(radial, bounds, 'count', { x: 99999, y: 0 })).count).toBe(
      MAX_REPEAT_COUNT,
    );
    // Shift steps in fives.
    expect(
      specOf(
        dragRepeatHandle(
          radial,
          bounds,
          'count',
          { x: handle.point.x + 36, y: 0 },
          { shift: true },
        ),
      ).count,
    ).toBe(10);
  });

  test('radius and sweep drags, with shift snapping', () => {
    expect(
      specOf(dragRepeatHandle(radial, bounds, 'radius', { x: 50, y: 125 })).radius,
    ).toBeCloseTo(100);
    expect(specOf(dragRepeatHandle(radial, bounds, 'radius', { x: 50, y: 25 })).radius).toBe(0);
    // South of centre is a 90° sweep; east is the full circle.
    expect(specOf(dragRepeatHandle(radial, bounds, 'angle', { x: 50, y: 125 })).angle).toBeCloseTo(
      90,
    );
    expect(specOf(dragRepeatHandle(radial, bounds, 'angle', { x: 150, y: 25 })).angle).toBe(360);
    const snapped = specOf(
      dragRepeatHandle(
        radial,
        bounds,
        'angle',
        { x: 50 + 100 * Math.cos(0.3), y: 25 + 100 * Math.sin(0.3) },
        { shift: true },
      ),
    );
    expect(snapped.angle).toBe(15);
  });

  test('grid extent drags change rows/columns, spacing drags clamp at 0', () => {
    // One more column pitch (124) past the extent edge.
    expect(specOf(dragRepeatHandle(grid, bounds, 'columns', { x: 472 + 124, y: 25 })).columns).toBe(
      5,
    );
    expect(specOf(dragRepeatHandle(grid, bounds, 'columns', { x: 10, y: 25 })).columns).toBe(1);
    expect(specOf(dragRepeatHandle(grid, bounds, 'rows', { x: 50, y: 170 + 60 })).rows).toBe(4);
    expect(specOf(dragRepeatHandle(grid, bounds, 'spacing-x', { x: 140, y: 25 })).spacingX).toBe(
      40,
    );
    expect(specOf(dragRepeatHandle(grid, bounds, 'spacing-y', { x: 50, y: 10 })).spacingY).toBe(0);
  });

  test('mirror offset and axis drags', () => {
    // Dragging the offset handle west/east moves the axis sideways.
    expect(
      specOf(dragRepeatHandle(mirror, bounds, 'offset', { x: 0, y: 25 })).mirrorOffset,
    ).toBeCloseTo(50);
    expect(
      specOf(dragRepeatHandle(mirror, bounds, 'offset', { x: 50, y: 25 })).mirrorOffset,
    ).toBeCloseTo(0);
    // Axis handle dragged east of the axis point makes a horizontal axis.
    const axis = repeatCanvasHandles(mirror, bounds).find((h) => h.role === 'axis')!;
    const horizontal = specOf(
      dragRepeatHandle(mirror, bounds, 'axis', { x: axis.point.x + 100, y: 25 }),
    );
    expect(horizontal.angle).toBeCloseTo(0);
    expect(horizontal.mirrorOffset).toBe(20);
  });

  test('degenerate and wrong-mode drags refuse by name', () => {
    expect(dragRepeatHandle(radial, bounds, 'angle', centre)).toEqual({
      ok: false,
      refusal: 'drag-on-centre',
    });
    expect(dragRepeatHandle(radial, bounds, 'rows', { x: 0, y: 0 })).toEqual({
      ok: false,
      refusal: 'handle-not-in-mode',
    });
    expect(dragRepeatHandle(radial, bounds, 'bogus', { x: 0, y: 0 })).toEqual({
      ok: false,
      refusal: 'unknown-handle',
    });
    expect(dragRepeatHandle(radial, bounds, 'radius', { x: Number.NaN, y: 0 })).toEqual({
      ok: false,
      refusal: 'non-finite-point',
    });
    const degenerate = { ...grid, spacingX: -100 };
    expect(dragRepeatHandle(degenerate, bounds, 'columns', { x: 200, y: 25 })).toEqual({
      ok: false,
      refusal: 'degenerate-grid-pitch',
    });
  });
});

describe('repeat validation and nudging', () => {
  test('validateRepeatSpec names structural problems', () => {
    expect(validateRepeatSpec(radial)).toBeNull();
    expect(validateRepeatSpec({ ...radial, count: 0 })).toBe('invalid-repeat-count');
    expect(validateRepeatSpec({ ...radial, count: 2.5 })).toBe('invalid-repeat-count');
    expect(validateRepeatSpec({ ...radial, count: MAX_REPEAT_COUNT + 1 })).toBe(
      'repeat-count-too-large',
    );
    expect(validateRepeatSpec({ ...grid, rows: 0 })).toBe('invalid-repeat-rows');
    expect(validateRepeatSpec({ ...grid, rows: 200, columns: 200 })).toBe(
      'repeat-instance-overflow',
    );
    expect(validateRepeatSpec({ ...radial, radius: Number.NaN })).toBe('non-finite-repeat-spec');
    // Negative spacing/offset are panel-legal and evaluate fine.
    expect(validateRepeatSpec({ ...grid, spacingX: -10 })).toBeNull();
    expect(validateRepeatSpec({ ...mirror, mirrorOffset: -30 })).toBeNull();
  });

  test('nudge steps discrete, length and angle handles', () => {
    expect(specOf(nudgeRepeatHandle(radial, 'count', 1)).count).toBe(9);
    expect(specOf(nudgeRepeatHandle(radial, 'count', 1, { shift: true })).count).toBe(13);
    expect(specOf(nudgeRepeatHandle(grid, 'columns', -1)).columns).toBe(3);
    expect(specOf(nudgeRepeatHandle(radial, 'radius', 1, { shift: true })).radius).toBe(90);
    expect(specOf(nudgeRepeatHandle(mirror, 'offset', -1)).mirrorOffset).toBe(19);
    expect(specOf(nudgeRepeatHandle(mirror, 'axis', 1, { shift: true })).angle).toBe(105);
    // Sweep wraps through the full circle instead of sticking at 360.
    expect(specOf(nudgeRepeatHandle(radial, 'angle', 1)).angle).toBe(1);
  });

  test('nudge refuses at floors and for zero steps', () => {
    expect(nudgeRepeatHandle({ ...radial, count: 1 }, 'count', -1)).toEqual({
      ok: false,
      refusal: 'at-minimum',
    });
    expect(nudgeRepeatHandle({ ...radial, radius: 0 }, 'radius', -1)).toEqual({
      ok: false,
      refusal: 'at-minimum',
    });
    expect(nudgeRepeatHandle(radial, 'count', 0)).toEqual({ ok: false, refusal: 'zero-nudge' });
    expect(nudgeRepeatHandle(grid, 'count', 1)).toEqual({
      ok: false,
      refusal: 'handle-not-in-mode',
    });
  });
});
