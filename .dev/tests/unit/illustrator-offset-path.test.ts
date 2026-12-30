import {
  describe,
  expect,
  test,
} from 'bun:test';
import type {
  Subpath,
  Vec,
} from '../../../plugins/vector/functions/illustrator/model';
import {
  defaultOffsetPathOptions,
  describeOffsetPath,
  normalizeOffsetPathOptions,
  type OffsetPathOptions,
  offsetMiterLimitEnabled,
  offsetPathServerInput,
  offsetPathSubpaths,
  offsetPolygon,
  parseOffsetPathFields,
} from '../../../plugins/vector/functions/illustrator/offset-path';
const square: Vec[] = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];

const area = (points: Vec[]): number => {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i] as Vec;
    const b = points[(i + 1) % points.length] as Vec;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum / 2);
};

const opts = (patch: Partial<OffsetPathOptions>): OffsetPathOptions => ({
  ...defaultOffsetPathOptions(),
  ...patch,
});

describe('offset path dialog fields (PLAN row 40)', () => {
  test('defaults are Illustrator dialog defaults', () => {
    expect(defaultOffsetPathOptions()).toEqual({ offset: 10, join: 'miter', miterLimit: 4 });
    expect(describeOffsetPath(defaultOffsetPathOptions())).toBe(
      'Offset Path: 10pt, miter (limit 4)',
    );
    expect(offsetMiterLimitEnabled(opts({ join: 'round' }))).toBe(false);
    expect(offsetMiterLimitEnabled(opts({ join: 'miter' }))).toBe(true);
  });

  test('normalize clamps to the server procedure ranges and drops junk', () => {
    expect(normalizeOffsetPathOptions({ offset: 99999, join: 'spiky', miterLimit: 0 })).toEqual({
      offset: 10000,
      join: 'miter',
      miterLimit: 1,
    });
    expect(normalizeOffsetPathOptions({ offset: 0, join: 'bevel', miterLimit: 500 })).toEqual({
      offset: 10,
      join: 'bevel',
      miterLimit: 100,
    });
    expect(normalizeOffsetPathOptions(null)).toEqual(defaultOffsetPathOptions());
  });

  test('field parse accepts unit expressions and negative insets', () => {
    const parsed = parseOffsetPathFields({ offset: '-2mm', join: 'round', miterLimit: 'junk' });
    expect(parsed.refusal).toBeNull();
    expect(parsed.options?.offset).toBeCloseTo((-2 * 72) / 25.4);
    expect(parsed.options?.join).toBe('round');
    // Miter limit is not parsed (or refused) for non-miter joins.
    expect(parsed.options?.miterLimit).toBe(4);
  });

  test('field parse refuses junk, zero, out-of-range and bad miter limits by name', () => {
    expect(
      parseOffsetPathFields({ offset: 'abc', join: 'miter', miterLimit: '4' }).refusal,
    ).toContain('not a valid length');
    expect(
      parseOffsetPathFields({ offset: '0pt', join: 'miter', miterLimit: '4' }).refusal,
    ).toContain('zero');
    expect(
      parseOffsetPathFields({ offset: '20000pt', join: 'miter', miterLimit: '4' }).refusal,
    ).toContain('exceeds');
    expect(
      parseOffsetPathFields({ offset: '10', join: 'miter', miterLimit: 'x' }).refusal,
    ).toContain('Miter limit');
    expect(
      parseOffsetPathFields({ offset: '10', join: 'miter', miterLimit: '0.5' }).refusal,
    ).toContain('outside');
  });

  test('server input maps delta/join/miterLimit', () => {
    expect(offsetPathServerInput(opts({ offset: -5, join: 'bevel', miterLimit: 9 }))).toEqual({
      delta: -5,
      join: 'bevel',
      miterLimit: 9,
    });
  });
});

describe('offset path geometry', () => {
  test('miter join expands a square to sharp corners', () => {
    const result = offsetPolygon(square, true, opts({ offset: 10, join: 'miter' }));
    expect(result.refusal).toBeNull();
    expect(result.points).toHaveLength(4);
    expect(area(result.points as Vec[])).toBeCloseTo(120 * 120);
    expect(result.points).toContainEqual({ x: -10, y: -10 });
    expect(result.points).toContainEqual({ x: 110, y: 110 });
  });

  test('positive offset expands regardless of winding', () => {
    const reversed = [...square].reverse();
    const result = offsetPolygon(reversed, true, opts({ offset: 10, join: 'miter' }));
    expect(result.refusal).toBeNull();
    expect(area(result.points as Vec[])).toBeCloseTo(120 * 120);
  });

  test('bevel join cuts each corner', () => {
    const result = offsetPolygon(square, true, opts({ offset: 10, join: 'bevel' }));
    expect(result.points).toHaveLength(8);
    // 120x120 minus four 10x10 right triangles.
    expect(area(result.points as Vec[])).toBeCloseTo(120 * 120 - 4 * 50);
  });

  test('round join arcs at the offset radius', () => {
    const result = offsetPolygon(square, true, opts({ offset: 10, join: 'round' }));
    const points = result.points as Vec[];
    expect(points.length).toBeGreaterThan(8);
    const cornerArc = points.filter((p) => p.x < 0 && p.y < 0);
    expect(cornerArc.length).toBeGreaterThan(1);
    for (const p of cornerArc) {
      expect(Math.hypot(p.x, p.y)).toBeCloseTo(10, 6);
    }
    // Between bevel and miter areas.
    expect(area(points)).toBeGreaterThan(120 * 120 - 4 * 50);
    expect(area(points)).toBeLessThan(120 * 120);
  });

  test('miter limit bevels a spike that exceeds it', () => {
    // Very sharp triangle: the tip miter ratio is far above 4.
    const spike: Vec[] = [
      { x: 0, y: 0 },
      { x: 200, y: 10 },
      { x: 0, y: 20 },
    ];
    const limited = offsetPolygon(spike, true, opts({ offset: 10, join: 'miter', miterLimit: 4 }));
    const generous = offsetPolygon(
      spike,
      true,
      opts({ offset: 10, join: 'miter', miterLimit: 100 }),
    );
    expect(limited.refusal).toBeNull();
    expect(generous.refusal).toBeNull();
    // Bevel fallback adds a point at the tip vs the single miter point.
    expect((limited.points as Vec[]).length).toBe((generous.points as Vec[]).length + 1);
    expect(area(limited.points as Vec[])).toBeLessThan(area(generous.points as Vec[]));
  });

  test('concave vertex trims to a single point on expansion', () => {
    const ell: Vec[] = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
      { x: 50, y: 50 },
      { x: 50, y: 100 },
      { x: 0, y: 100 },
    ];
    const result = offsetPolygon(ell, true, opts({ offset: 10, join: 'bevel' }));
    expect(result.refusal).toBeNull();
    // 5 convex bevels (2 pts each) + 1 concave trim (1 pt).
    expect(result.points).toHaveLength(11);
    expect(result.points).toContainEqual({ x: 60, y: 60 });
  });

  test('negative offset insets; collapsing inset refuses by name', () => {
    const inset = offsetPolygon(square, true, opts({ offset: -10, join: 'miter' }));
    expect(inset.refusal).toBeNull();
    expect(area(inset.points as Vec[])).toBeCloseTo(80 * 80);
    const collapsed = offsetPolygon(square, true, opts({ offset: -60, join: 'miter' }));
    expect(collapsed.points).toBeNull();
    expect(collapsed.refusal).toContain('collapses');
  });

  test('open polyline offsets to the established side with joins', () => {
    const line: Vec[] = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    const result = offsetPolygon(line, false, opts({ offset: 10, join: 'miter' }));
    expect(result.refusal).toBeNull();
    expect(result.points).toEqual([
      { x: 0, y: -10 },
      { x: 110, y: -10 },
      { x: 110, y: 100 },
    ]);
  });

  test('degenerate input refuses instead of returning junk', () => {
    expect(offsetPolygon([{ x: 0, y: 0 }], false, opts({})).refusal).toContain('at least 2');
    expect(
      offsetPolygon(
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 20, y: 0 },
        ],
        true,
        opts({}),
      ).refusal,
    ).toContain('zero-area');
    expect(offsetPathSubpaths([], opts({})).refusal).toContain('selected path');
  });

  test('subpaths apply per-subpath and refuse as a set', () => {
    const closed: Subpath = { closed: true, anchors: square.map((point) => ({ point })) };
    const ok = offsetPathSubpaths([closed], opts({ offset: 5, join: 'bevel' }));
    expect(ok.refusal).toBeNull();
    expect(ok.subpaths?.[0]?.closed).toBe(true);
    expect(ok.subpaths?.[0]?.anchors).toHaveLength(8);
    const bad = offsetPathSubpaths([closed, closed], opts({ offset: -60 }));
    expect(bad.subpaths).toBeNull();
    expect(bad.refusal).toContain('collapses');
  });
});
