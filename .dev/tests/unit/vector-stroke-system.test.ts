import { describe, expect, test } from 'bun:test';
import { alignedDashPattern } from '@dockflow/plugin-vector/functions/illustrator/aligned-dash-pattern';
import { arrowheadPolygon } from '@dockflow/plugin-vector/functions/illustrator/arrowhead-polygon';
import { cornerIndices } from '@dockflow/plugin-vector/functions/illustrator/corner-indices';
import { dashRuns } from '@dockflow/plugin-vector/functions/illustrator/dash-runs';
import type { StrokeStyle, Subpath } from '@dockflow/plugin-vector/functions/illustrator/model';
import { outlineStrokeFull } from '@dockflow/plugin-vector/functions/illustrator/outline-stroke-full';
import { polylineLength } from '@dockflow/plugin-vector/functions/illustrator/polyline-length';
import { strokePreviewBounds } from '@dockflow/plugin-vector/functions/illustrator/stroke-preview-bounds';

const style = (patch: Partial<StrokeStyle> = {}): StrokeStyle => ({
  weight: 4,
  cap: 'butt',
  join: 'miter',
  miterLimit: 4,
  dash: [],
  dashOffset: 0,
  align: 'center',
  arrowStart: 'none',
  arrowEnd: 'none',
  arrowScale: 1,
  ...patch,
});
const line = (pts: [number, number][], closed = false): Subpath => ({
  closed,
  anchors: pts.map(([x, y]) => ({ point: { x, y } })),
});

describe('vector stroke system (§9)', () => {
  test('aligned pattern fits integer repeats exactly', () => {
    const fitted = alignedDashPattern([8, 4], 100);
    // n dashes + (n-1) gaps fill the run exactly, dash at both ends
    const n = Math.round((100 + fitted[1]!) / (fitted[0]! + fitted[1]!));
    expect(n * fitted[0]! + (n - 1) * fitted[1]!).toBeCloseTo(100, 6);
    expect(fitted[0]! / fitted[1]!).toBeCloseTo(2, 6);
    expect(alignedDashPattern([], 100)).toEqual([]);
    expect(alignedDashPattern([6], 48)[0]).toBeCloseTo(48 / 9, 6);
  });

  test('corner detection finds the elbow only', () => {
    expect(
      cornerIndices([
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 80 },
      ]),
    ).toEqual([2]);
  });

  test('corners dash alignment lands dashes on corners and ends', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 97, y: 0 },
      { x: 97, y: 61 },
    ];
    const runs = dashRuns(pts, false, style({ dash: [10, 6], dashAlign: 'corners' }));
    const starts = runs.map((r) => r[0]);
    const ends = runs.map((r) => r[r.length - 1]!);
    expect(starts[0]).toEqual({ x: 0, y: 0 });
    expect(ends.some((p) => Math.abs(p.x - 97) < 0.01 && Math.abs(p.y) < 0.01)).toBe(true);
    expect(ends[ends.length - 1]).toEqual({ x: 97, y: 61 });
    // plain mode does not adjust: first gap ends at 10, dash resumes 16
    const plain = dashRuns(pts, false, style({ dash: [10, 6] }));
    expect(plain[0]![plain[0]!.length - 1]!.x).toBeCloseTo(10, 6);
  });

  test('preview bounds include weight, align, caps and arrows', () => {
    const sub = [
      line([
        [0, 0],
        [100, 0],
      ]),
    ];
    const centred = strokePreviewBounds(sub, style());
    expect(centred).toEqual({ x: -8, y: -8, width: 116, height: 16 }); // miter-capped grow
    const inside = strokePreviewBounds(
      [
        line(
          [
            [0, 0],
            [100, 100],
            [200, 0],
          ],
          true,
        ),
      ],
      style({ align: 'inside', join: 'bevel' }),
    );
    expect(inside?.x).toBe(0);
    const arrow = strokePreviewBounds(sub, style({ arrowEnd: 'triangle', join: 'bevel' }));
    expect(arrow?.width ?? 0).toBeGreaterThan(100);
    const brush = strokePreviewBounds(sub, style({ join: 'bevel' }), 30);
    expect(brush?.height).toBe(30);
  });

  test('outline expansion: dashes, arrows, width profile', () => {
    const dashed = outlineStrokeFull(
      [
        line([
          [0, 0],
          [100, 0],
        ]),
      ],
      style({ dash: [10, 10] }),
    );
    expect(dashed.length).toBe(5);
    expect(dashed.every((s) => s.closed && s.anchors.length >= 4)).toBe(true);
    const arrowed = outlineStrokeFull(
      [
        line([
          [0, 0],
          [100, 0],
        ]),
      ],
      style({ arrowStart: 'bar', arrowEnd: 'triangle' }),
    );
    expect(arrowed.length).toBe(3);
    const tip = Math.max(...arrowed.flatMap((s) => s.anchors.map((a) => a.point.x)));
    expect(tip).toBe(100);
    const tapered = outlineStrokeFull(
      [
        line([
          [0, 0],
          [100, 0],
        ]),
      ],
      style({
        widthPoints: [
          { position: 0, width: 0 },
          { position: 1, width: 20 },
        ],
      }),
    );
    const ys = tapered[0]!.anchors.map((a) => a.point.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(20, 6);
  });

  test('arrowhead polygons per kind', () => {
    const tip = { x: 100, y: 0 };
    const dir = { x: 1, y: 0 };
    expect(arrowheadPolygon(tip, dir, style({ arrowEnd: 'triangle' }), 'end')).toHaveLength(3);
    expect(arrowheadPolygon(tip, dir, style({ arrowEnd: 'diamond' }), 'end')).toHaveLength(4);
    expect(arrowheadPolygon(tip, dir, style({ arrowEnd: 'circle' }), 'end')).toHaveLength(16);
    expect(arrowheadPolygon(tip, dir, style(), 'end')).toEqual([]);
    expect(
      polylineLength([
        { x: 0, y: 0 },
        { x: 3, y: 4 },
      ]),
    ).toBe(5);
  });
});
