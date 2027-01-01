import { describe, expect, test } from 'bun:test';
import {
  breakEntity,
  buildArc,
  buildCircle,
  buildConic,
  buildEllipse,
  buildPolygon,
  buildRectangle,
  buildSlot,
  buildSpline,
  chamferCorner,
  circularPattern,
  entityLength,
  filletCorner,
  mirrorEntities,
  offsetEntities,
  rectangularPattern,
  scaleEntities,
  sketchHealth,
  snapCandidates,
  trimExtendLine,
} from '@dockflow/plugin-cad/functions/sketch-geometry';

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

describe('cad sketch builders', () => {
  test('rectangle corner/centre/three-point areas', () => {
    expect(
      close(
        Math.abs(sketchHealth(buildRectangle('corner', [0, 0], [10, 5])).profiles[0]?.area ?? 0),
        50,
      ),
    ).toBe(true);
    expect(
      close(
        Math.abs(sketchHealth(buildRectangle('centre', [0, 0], [5, 2.5])).profiles[0]?.area ?? 0),
        50,
      ),
    ).toBe(true);
    const angled = buildRectangle('three-point', [0, 0], [10, 0], [10, 4]);
    expect(close(Math.abs(sketchHealth(angled).profiles[0]?.area ?? 0), 40)).toBe(true);
  });
  test('circle modes agree', () => {
    const a = buildCircle('centre-diameter', [0, 0], [10, 0])[0];
    const b = buildCircle('two-point', [-5, 0], [5, 0])[0];
    const c = buildCircle('three-point', [5, 0], [0, 5], [-5, 0])[0];
    for (const circ of [a, b, c]) {
      expect(circ?.type).toBe('circle');
      if (circ?.type === 'circle') expect(close(circ.r, 5)).toBe(true);
    }
  });
  test('arc tangent at start', () => {
    const arc = buildArc('tangent', [0, 0], [10, 0], [10, 10])[0];
    expect(arc?.type).toBe('arc');
    if (arc?.type === 'arc') {
      // centre on perpendicular through origin => xm,ym equidistant logic:
      // arc length quarter of r=10 circle
      expect(close(entityLength(arc), (Math.PI * 10) / 2, 0.01)).toBe(true);
    }
  });
  test('polygon inscribed/circumscribed/edge', () => {
    const hex = buildPolygon('inscribed', 6, [0, 0], [10, 0]);
    expect(hex.length).toBe(6);
    expect(close(entityLength(hex[0] as never), 10)).toBe(true);
    const circ = buildPolygon('circumscribed', 4, [0, 0], [5, 0]);
    expect(close(Math.abs(sketchHealth(circ).profiles[0]?.area ?? 0), 100, 0.01)).toBe(true);
    const edge = buildPolygon('edge', 4, [0, 0], [10, 0]);
    expect(close(Math.abs(sketchHealth(edge).profiles[0]?.area ?? 0), 100, 0.01)).toBe(true);
  });
  test('slot overall length and closed profile', () => {
    const slot = buildSlot('overall', [0, 0], [30, 0], 10);
    const health = sketchHealth(slot);
    expect(health.profiles[0]?.closed).toBe(true);
    expect(close(Math.abs(health.profiles[0]?.area ?? 0), 20 * 10 + Math.PI * 25, 1)).toBe(true);
    expect(sketchHealth(buildSlot('centre-point', [0, 0], [10, 0], 6)).profiles[0]?.closed).toBe(
      true,
    );
    expect(buildSlot('three-point-arc', [10, 0], [0, 10], 4, [-10, 0]).length).toBe(4);
  });
  test('ellipse/spline/conic sample endpoints', () => {
    const ellipse = buildEllipse([0, 0], 10, 5);
    expect(ellipse.length).toBe(4);
    expect(sketchHealth(ellipse).profiles[0]?.closed).toBe(true);
    const spline = buildSpline(
      'fit',
      [
        [0, 0],
        [10, 10],
        [20, 0],
      ],
      4,
    );
    expect(spline.length).toBe(8);
    const control = buildSpline(
      'control',
      [
        [0, 0],
        [10, 10],
        [20, 0],
      ],
      4,
    );
    expect(control.length).toBe(8);
    const conic = buildConic([0, 0], [10, 10], [20, 0], 0.5, 8);
    expect(conic.length).toBe(8);
  });
});

describe('cad sketch transforms + health', () => {
  test('mirror/pattern/offset/scale', () => {
    const rect = buildRectangle('corner', [0, 0], [10, 5]);
    const mirrored = mirrorEntities(rect, [20, 0], [20, 1]);
    expect(close(Math.abs(sketchHealth(mirrored).profiles[0]?.area ?? 0), 50)).toBe(true);
    expect(circularPattern(rect, [0, 0], 4).length).toBe(16);
    expect(rectangularPattern(rect, 3, 2, [15, 10]).length).toBe(24);
    const offset = offsetEntities(buildCircle('two-point', [-5, 0], [5, 0]), 2);
    expect(offset[0]?.type === 'circle' && close(offset[0].r, 7)).toBe(true);
    const scaled = scaleEntities(rect, [0, 0], 2);
    expect(close(Math.abs(sketchHealth(scaled).profiles[0]?.area ?? 0), 200)).toBe(true);
  });
  test('trim/extend/break/fillet/chamfer', () => {
    const lineEnt = { type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 } as const;
    expect(close(entityLength(trimExtendLine(lineEnt, 0, 1.5)[0] as never), 15)).toBe(true);
    expect(breakEntity(lineEnt, 0.4).length).toBe(2);
    const a = { type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 } as const;
    const b = { type: 'line', x1: 10, y1: 0, x2: 10, y2: 10 } as const;
    const filleted = filletCorner(a, b, 2);
    expect(filleted.length).toBe(3);
    expect(filleted[1]?.type).toBe('arc');
    expect(chamferCorner(a, b, 2, 3).length).toBe(3);
  });
  test('health: nested island, open ends, duplicates, self-intersection', () => {
    const outer = buildRectangle('corner', [0, 0], [40, 40]);
    const inner = buildRectangle('corner', [10, 10], [20, 20]);
    const health = sketchHealth([...outer, ...inner]);
    expect(health.profiles.map((p) => p.depth).sort()).toEqual([0, 1]);
    const bowtie = sketchHealth([
      { type: 'line', x1: 0, y1: 0, x2: 10, y2: 10 },
      { type: 'line', x1: 10, y1: 10, x2: 10, y2: 0 },
      { type: 'line', x1: 10, y1: 0, x2: 0, y2: 10 },
      { type: 'line', x1: 0, y1: 10, x2: 0, y2: 0 },
    ]);
    expect(bowtie.selfIntersections.length).toBeGreaterThan(0);
    const dup = sketchHealth([outer[0] as never, outer[0] as never]);
    expect(dup.duplicatePairs.length).toBe(1);
    expect(sketchHealth([outer[0] as never]).openEnds.length).toBe(2);
  });
  test('snaps rank endpoint/grid/angle', () => {
    const rect = buildRectangle('corner', [0, 0], [10, 10]);
    const snaps = snapCandidates(rect, [10.1, 0.1], {
      gridSpacing: 5,
      angleIncrementDeg: 45,
      origin: [0, 0],
    });
    expect(snaps.slice(0, 3).some((s) => s.kind === 'endpoint')).toBe(true);
    expect(snaps[0]?.distance).toBeLessThanOrEqual(snaps[1]?.distance ?? Infinity);
    expect(snaps.some((s) => s.kind === 'grid')).toBe(true);
    expect(snaps.some((s) => s.kind === 'angle')).toBe(true);
  });

  test('health: panel-grown sketch (pattern transforms) stays fast and exact', () => {
    // Mirror/pattern/offset transforms multiply entities; the smoke
    // panel reaches thousands. Health must not pair-stringify.
    let entities = buildRectangle('corner', [-20, -10], [20, 10]);
    entities = [...entities, ...mirrorEntities(entities, [0, 0], [0, 1])];
    entities = circularPattern(entities, [0, 0], 4);
    entities = rectangularPattern(entities, 2, 2, [45, 30]);
    entities = [...entities, ...offsetEntities(entities, 2)];
    expect(entities.length).toBeGreaterThan(100);
    const started = performance.now();
    const health = sketchHealth(entities);
    expect(performance.now() - started).toBeLessThan(2_000);
    expect(health.profiles.length).toBeGreaterThan(0);
    expect(health.totalLength).toBeGreaterThan(0);
  });
});
