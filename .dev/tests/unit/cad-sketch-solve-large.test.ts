import { describe, expect, test } from 'bun:test';
import {
  CAD_THUMBNAIL_MAX_POINTS,
  cadDesignThumbnailSvg,
} from '@dockflow/plugin-cad/functions/cad-design-thumbnail-svg';
import type { CadConstraint, CadSketchEntity } from '@dockflow/plugin-cad/functions/cad-types';
import { defaultCadDesign } from '@dockflow/plugin-cad/functions/cad-types';
import { autoDimension, inferConstraints } from '@dockflow/plugin-cad/functions/sketch-dimensions';
import {
  buildCircle,
  buildEllipse,
  buildPolygon,
  buildRectangle,
  buildSlot,
  buildSpline,
  circularPattern,
  offsetEntities,
  sketchHealth,
} from '@dockflow/plugin-cad/functions/sketch-geometry';
import { solveSketch } from '@dockflow/plugin-cad/functions/solve-sketch';
import { prepareDesignWithReport } from '../../../packages/server/src/cad/shared';

/**
 * Regression: the CAD panel's own buttons (builders in SketchSection
 * order, then Circular pattern / Offset) append hundreds of
 * unconstrained entities to the default constrained Sketch1. The
 * solver used to count every entity against its dense-solve cap and
 * return solved=false with an empty conflicting set, so recompute
 * hard-failed the whole design naming no constraint.
 */
function smokeSketch(): { entities: CadSketchEntity[]; constraints: CadConstraint[] } {
  const design = defaultCadDesign();
  const sketch = design.features[0];
  if (sketch?.kind !== 'sketch') throw new Error('default design starts with Sketch1');
  let entities: CadSketchEntity[] = [
    ...sketch.entities,
    ...buildRectangle('corner', [-20, -10], [20, 10]),
    ...buildRectangle('centre', [0, 0], [20, 10]),
    ...buildRectangle('three-point', [-20, -10], [20, -10], [20, 10]),
    ...buildCircle('centre-diameter', [0, 0], [30, 0]),
    ...buildCircle('two-point', [-15, 0], [15, 0]),
    ...buildCircle('three-point', [15, 0], [0, 15], [-15, 0]),
    ...buildEllipse([0, 0], 20, 10),
    ...buildPolygon('inscribed', 6, [0, 0], [20, 0]),
    ...buildPolygon('circumscribed', 6, [0, 0], [20, 0]),
    ...buildPolygon('edge', 6, [-10, -10], [10, -10]),
    ...buildSlot('overall', [-20, 0], [20, 0], 10),
    ...buildSlot('centre-to-centre', [-15, 0], [15, 0], 10),
    ...buildSpline('fit', [
      [-20, 0],
      [-10, 12],
      [10, -12],
      [20, 0],
    ]),
    ...buildSpline('control', [
      [-20, 0],
      [-10, 16],
      [10, 16],
      [20, 0],
    ]),
  ];
  entities = circularPattern(entities, [0, 0], 4);
  entities = [...entities, ...offsetEntities(entities, 2)];
  return { entities, constraints: sketch.constraints ?? [] };
}

describe('cad sketch solve with panel-grown sketches', () => {
  test('spline/pattern/offset sketch solves with every entity preserved', () => {
    const { entities, constraints } = smokeSketch();
    expect(entities.length).toBe(776);
    const result = solveSketch(entities, constraints);
    expect(result.solved).toBe(true);
    expect(result.conflictingConstraintIds).toEqual([]);
    expect(result.entities.length).toBe(entities.length);
    // Unconstrained copies pass through untouched; DOF covers them.
    expect(result.entities[100]).toEqual(entities[100] as CadSketchEntity);
    expect(result.unconstrainedEntities).toContain(100);
    expect(result.dof).toBe(3192);
    expect(result.dimensionValues).toEqual([
      { id: 'c9', value: 50 },
      { id: 'c10', value: 30 },
    ]);
  });

  test('driving dimension still moves the constrained subset', () => {
    const { entities, constraints } = smokeSketch();
    const widened = constraints.map((c) => (c.id === 'c9' ? { ...c, value: 60 } : c));
    const result = solveSketch(entities, widened as CadConstraint[]);
    expect(result.solved).toBe(true);
    expect(result.dimensionValues.find((d) => d.id === 'c9')?.value).toBeCloseTo(60, 5);
    expect(result.entities[100]).toEqual(entities[100] as CadSketchEntity);
  });

  test('recompute preparation accepts the panel-grown design', () => {
    const { entities, constraints } = smokeSketch();
    const design = defaultCadDesign();
    const grown = {
      ...design,
      features: design.features.map((feature) =>
        feature.kind === 'sketch' ? { ...feature, entities, constraints } : feature,
      ),
    };
    const prepared = prepareDesignWithReport(grown);
    const sketch = prepared.document.features[0];
    expect(sketch?.kind).toBe('sketch');
    if (sketch?.kind === 'sketch') expect(sketch.entities.length).toBe(entities.length);
  });

  test('a genuine conflict names the unsatisfied constraints', () => {
    const entities: CadSketchEntity[] = [{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }];
    const result = solveSketch(entities, [
      { id: 'len-a', kind: 'length', entity: 0, value: 10 },
      { id: 'len-b', kind: 'length', entity: 0, value: 20 },
      { id: 'fix-a', kind: 'fix', point: { entity: 0, point: 'start' }, x: 0, y: 0 },
      { id: 'fix-b', kind: 'fix', point: { entity: 0, point: 'end' }, x: 10, y: 0 },
    ]);
    expect(result.solved).toBe(false);
    expect(result.status).toBe('conflicting');
    expect(result.conflictingConstraintIds).toContain('len-b');
  });

  test('over-cap fully-constrained sketch reports its actual residuals', () => {
    // 150 lines, every one length-constrained: past the dense cap even
    // after subsetting. Satisfied at the current pose solves; an
    // unsatisfied dimension is named instead of an empty conflict set.
    const entities: CadSketchEntity[] = Array.from({ length: 150 }, (_, i) => ({
      type: 'line' as const,
      x1: i * 20,
      y1: 0,
      x2: i * 20 + 10,
      y2: 0,
    }));
    const satisfied: CadConstraint[] = entities.map((_, i) => ({
      id: `len-${i}`,
      kind: 'length',
      entity: i,
      value: 10,
    }));
    const ok = solveSketch(entities, satisfied);
    expect(ok.solved).toBe(true);
    expect(ok.conflictingConstraintIds).toEqual([]);

    const unsatisfied = satisfied.map((c) => (c.id === 'len-7' ? { ...c, value: 25 } : c));
    const bad = solveSketch(entities, unsatisfied as CadConstraint[]);
    expect(bad.solved).toBe(false);
    expect(bad.conflictingConstraintIds).toEqual(['len-7']);
  });
});

describe('cad panel-grown sketch dimension generation stays bounded', () => {
  test('auto-dimension is idempotent: a second click generates nothing', () => {
    const { entities, constraints } = smokeSketch();
    const generated = autoDimension(entities, constraints);
    expect(generated.length).toBe(1458);
    // Regression: non-axis lines used to gain a fresh distanceX on
    // every click (+480 constraints per click on this sketch).
    expect(autoDimension(entities, [...constraints, ...generated])).toEqual([]);
  });

  test('inference emits a spanning forest, not the complete graph', () => {
    const { entities, constraints } = smokeSketch();
    const inferred = inferConstraints(entities, { existing: constraints });
    // Complete-graph inference returned 47,844 candidates here
    // (parallel/equal/perpendicular over every pattern copy pair);
    // applying them appended ~49k constraints and crashed the
    // renderer. The spanning forest carries the same closure.
    expect(inferred.length).toBe(3376);
    const byKind = (kind: string) => inferred.filter((i) => i.constraint.kind === kind).length;
    expect(byKind('parallel')).toBe(612);
    expect(byKind('perpendicular')).toBe(38);
    expect(byKind('equal')).toBe(744);
    expect(byKind('coincident')).toBe(759);
    // No duplicate kind+entity-set is emitted.
    const keys = inferred.map((i) => {
      const c = i.constraint;
      const ref = (r: { entity: number; point: string }) => `${r.entity}.${r.point}`;
      if ('a' in c && 'b' in c)
        return typeof c.a === 'number'
          ? `${c.kind}:${[c.a, c.b as number].sort((x, y) => x - y).join(',')}`
          : `${c.kind}:${[ref(c.a as never), ref(c.b as never)].sort().join(',')}`;
      if ('point' in c) return `${c.kind}:${ref(c.point)}:${'entity' in c ? c.entity : ''}`;
      return `${c.kind}:${'entity' in c ? c.entity : ''}`;
    });
    expect(new Set(keys).size).toBe(keys.length);
    // Inference over its own output bridges nothing new for the
    // transitive relations (seeded spanning forests).
    const again = inferConstraints(entities, {
      existing: [...constraints, ...inferred.map((i) => i.constraint)],
    });
    expect(
      again.filter((i) =>
        ['parallel', 'perpendicular', 'equal', 'concentric', 'coincident'].includes(
          i.constraint.kind,
        ),
      ),
    ).toEqual([]);
  });

  test('inference chains equivalence classes on a small exact sketch', () => {
    // 5 horizontal + 5 vertical equal-length lines, all sharing the
    // origin endpoint: complete graph would be 20 parallel + 25
    // perpendicular + 45 equal + 45 coincident.
    const entities: CadSketchEntity[] = [
      ...Array.from({ length: 5 }, (_, i) => ({
        type: 'line' as const,
        x1: 0,
        y1: 0,
        x2: 10,
        y2: i * 0,
      })),
      ...Array.from({ length: 5 }, () => ({
        type: 'line' as const,
        x1: 0,
        y1: 0,
        x2: 0,
        y2: 10,
      })),
    ];
    const inferred = inferConstraints(entities);
    const byKind = (kind: string) => inferred.filter((i) => i.constraint.kind === kind).length;
    expect(byKind('parallel')).toBe(8);
    expect(byKind('perpendicular')).toBe(1);
    expect(byKind('equal')).toBe(9);
    expect(byKind('coincident')).toBe(17);
  });

  test('sketch health output is exact on the panel-grown sketch', () => {
    const { entities } = smokeSketch();
    const health = sketchHealth(entities);
    expect(health.profiles.length).toBe(296);
    expect(health.profiles.filter((profile) => profile.closed).length).toBe(84);
    expect(health.duplicatePairs.length).toBe(260);
    expect(health.selfIntersections.length).toBe(9776);
    expect(health.openEnds.length).toBe(424);
  });
});

describe('cad per-click path on the panel-grown sketch stays bounded', () => {
  test('thumbnail ring is sampled to the point cap, framing exact', () => {
    const { entities, constraints } = smokeSketch();
    const design = {
      ...defaultCadDesign(),
      features: defaultCadDesign().features.map((feature) =>
        feature.kind === 'sketch' ? { ...feature, entities, constraints } : feature,
      ),
    };
    const svg = cadDesignThumbnailSvg(design, 'Untitled design');
    // 776 entities drew ~1,552 ring points / ~44 KB per thumbnail;
    // a version list renders one per row. Exact bound: at most
    // CAD_THUMBNAIL_MAX_POINTS points per ring, two rings.
    const rings = [...svg.matchAll(/<polygon points="([^"]*)"/g)].map((match) =>
      (match[1] ?? '').split(' ').filter(Boolean),
    );
    expect(rings.length).toBe(2);
    for (const ring of rings) expect(ring.length).toBeLessThanOrEqual(CAD_THUMBNAIL_MAX_POINTS);
    expect(svg.length).toBeLessThan(16_000);
    expect(cadDesignThumbnailSvg(design, 'Untitled design')).toBe(svg);
  });

  test('solve with auto-dimension + inferred constraints completes under 1s', () => {
    const { entities, constraints } = smokeSketch();
    const withAuto = [...constraints, ...autoDimension(entities, constraints)];
    const grown = [
      ...withAuto,
      ...inferConstraints(entities, { existing: withAuto }).map((entry) => entry.constraint),
    ].slice(0, 10_000);
    expect(grown.length).toBe(4641);
    const started = performance.now();
    const result = solveSketch(entities, grown);
    const elapsedMs = performance.now() - started;
    // The smoke settle cap is 10s; an ordinary click's solve must be
    // well under 1s so settle detects idle instead of capping.
    expect(elapsedMs).toBeLessThan(1_000);
    expect(result.entities.length).toBe(entities.length);
    expect(result.conflictingConstraintIds.length).toBe(174);
  });
});
