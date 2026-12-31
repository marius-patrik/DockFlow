import { describe, expect, test } from 'bun:test';
import type { CadConstraint, CadSketchEntity } from '@dockflow/plugin-cad/functions/cad-types';
import { defaultCadDesign } from '@dockflow/plugin-cad/functions/cad-types';
import {
  buildCircle,
  buildEllipse,
  buildPolygon,
  buildRectangle,
  buildSlot,
  buildSpline,
  circularPattern,
  offsetEntities,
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
    expect(entities.length).toBeGreaterThan(400);
    const result = solveSketch(entities, constraints);
    expect(result.solved).toBe(true);
    expect(result.conflictingConstraintIds).toEqual([]);
    expect(result.entities.length).toBe(entities.length);
    // Unconstrained copies pass through untouched; DOF covers them.
    expect(result.entities[100]).toEqual(entities[100] as CadSketchEntity);
    expect(result.unconstrainedEntities).toContain(100);
    expect(result.dof).toBeGreaterThan(1000);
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
