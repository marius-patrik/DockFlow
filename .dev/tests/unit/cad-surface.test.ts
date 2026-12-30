import { describe, expect, test } from 'bun:test';
import { continuityReport } from '../../../packages/client/src/lib/cad/continuity-report';
import { projectCurve } from '../../../packages/client/src/lib/cad/project-curve';
import { resolveSurface } from '../../../packages/client/src/lib/cad/resolve-surface';
import { silhouetteSplitLine } from '../../../packages/client/src/lib/cad/silhouette-split-line';
import { surfaceBrowser } from '../../../packages/client/src/lib/cad/surface-browser';
import { surfaceCatalogue } from '../../../packages/client/src/lib/cad/surface-surface-catalogue';
import { wrapCurve } from '../../../packages/client/src/lib/cad/wrap-curve';
import { zebraPlan } from '../../../packages/client/src/lib/cad/zebra-plan';

describe('cad surface depth (slice 32)', () => {
  test('catalogue lists operations and option sets', () => {
    const catalogue = surfaceCatalogue();
    expect(catalogue.operations).toContain('surfaceSweep');
    expect(catalogue.operations).toContain('trimSurface');
    expect(catalogue.patchEdgeConditions).toEqual(['free', 'tangent', 'curvature']);
    expect(catalogue.ruledDirectionTypes).toEqual(['normal', 'tangent', 'sweep']);
  });

  test('sweep resolution: path length, rail scale, junk warnings', () => {
    const sweep = resolveSurface({
      kind: 'surfaceSweep',
      path: [
        [0, 0, 0],
        [0, 0, 30],
        [40, 0, 30],
      ],
      railScale: 1.5,
    });
    expect(sweep.pathLength).toBe(70);
    expect(sweep.railScale).toBe(1.5);
    expect(sweep.warnings).toEqual([]);
    expect(resolveSurface({ kind: 'surfaceSweep', path: [[0, 0, 0]] }).warnings.length).toBe(1);
    expect(resolveSurface({ kind: 'nope' }).warnings[0]).toContain('unknown');
  });

  test('patch edge condition + guide points; ruled needs two sections', () => {
    const patch = resolveSurface({
      kind: 'patch',
      edgeCondition: 'curvature',
      guidePoints: [[0, 0, 8]],
      z: 0,
    });
    expect(patch.edgeCondition).toBe('curvature');
    expect(patch.warnings).toEqual([]);
    expect(resolveSurface({ kind: 'patch', edgeCondition: 'tangent' }).warnings.length).toBe(1);
    expect(resolveSurface({ kind: 'ruledSurface', sections: [{}] }).warnings.length).toBe(1);
    const ruled = resolveSurface({
      kind: 'ruledSurface',
      sections: [{}, {}],
      directionType: 'sweep',
    });
    expect(ruled.directionType).toBe('sweep');
    expect(ruled.warnings).toEqual([]);
  });

  test('trim/extend/fillet/chamfer validation', () => {
    expect(resolveSurface({ kind: 'trimSurface', plane: 'XZ', keep: 'negative' }).keep).toBe(
      'negative',
    );
    expect(resolveSurface({ kind: 'extendSurface', distance: 0 }).warnings.length).toBe(1);
    expect(resolveSurface({ kind: 'surfaceFillet', radius: -1 }).warnings.length).toBe(1);
    expect(resolveSurface({ kind: 'surfaceChamfer', distance: 2 }).warnings).toEqual([]);
  });

  test('continuity grades G2/G1/G0/broken', () => {
    expect(continuityReport({}).grade).toBe('G2');
    expect(continuityReport({ curvatureDelta: 0.1 }).grade).toBe('G1');
    expect(continuityReport({ angleDeg: 3 }).grade).toBe('G0');
    expect(continuityReport({ gapMm: 1 }).grade).toBe('broken');
  });

  test('zebra plan clamps stripes', () => {
    expect(zebraPlan({ stripeCount: 9999 }).stripeCount).toBe(200);
    expect(zebraPlan({}).stripeCount).toBe(24);
  });

  test('project curve flattens onto plane; wrap preserves arc length', () => {
    const projected = projectCurve({
      points: [
        [0, 0, 5],
        [10, 0, 9],
      ],
      plane: 'XY',
      offset: 2,
    });
    expect(projected.points).toEqual([
      [0, 0, 2],
      [10, 0, 2],
    ]);
    expect(projected.length).toBe(10);
    const wrapped = wrapCurve({
      points: [
        [0, 0, 0],
        [Math.PI * 10, 0, 0],
      ],
      radius: 10,
    });
    // Half circumference wraps to the opposite side of the cylinder.
    expect(Math.abs((wrapped.points[1]?.[0] ?? 0) - 0)).toBeLessThan(1e-9);
    expect(Math.abs((wrapped.points[1]?.[2] ?? 0) + 20)).toBeLessThan(1e-9);
  });

  test('silhouette picks normals perpendicular to pull; browser inventories', () => {
    const line = silhouetteSplitLine({
      samples: [
        { point: [1, 0, 0], normal: [1, 0, 0] },
        { point: [0, 0, 1], normal: [0, 0, 1] },
      ],
      pullDirection: [0, 0, 1],
    });
    expect(line.points).toEqual([[1, 0, 0]]);
    const browser = surfaceBrowser([
      { id: 'a', kind: 'patch', name: 'Patch A' },
      { id: 'b', kind: 'extrude', name: 'Solid' },
      { id: 'c', kind: 'trimSurface', name: 'Trim', visible: false },
    ]);
    expect(browser.count).toBe(2);
    expect(browser.visibleCount).toBe(1);
  });
});
