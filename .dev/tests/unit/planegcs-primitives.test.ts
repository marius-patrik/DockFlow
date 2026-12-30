import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
import { planegcsPrimitives, planegcsPrimitives } from '@dockflow/plugin-cad/functions/planegcs-primitives';
=======
import { planegcsPrimitives } from '@dockflow/plugin-cad/functions/planegcs-primitives';
>>>>>>> origin/agent/fix-final-devtools
import { measureDimension, solveSketch } from '@dockflow/plugin-cad/functions/solve-sketch';
import { solveSketchPlanegcs } from '../../../packages/server/src/cad/planegcs-solve';

const entities = [
  { type: 'line' as const, x1: 0, y1: 0, x2: 10, y2: 1 },
  { type: 'circle' as const, cx: 20, cy: 0, r: 5 },
];

describe('planegcs primitives', () => {
  test('maps geometry and constraints, reports unsupported', () => {
    const mapping = planegcsPrimitives(entities, [
      { id: 'h', kind: 'horizontal', entity: 0 },
      { id: 'r', kind: 'radius', entity: 1, value: 5 },
      {
        id: 'dx',
        kind: 'distanceX',
        a: { entity: 0, point: 'start' },
        b: { entity: 0, point: 'end' },
        value: 10,
      },
    ]);
    expect(mapping.primitives.some((p) => p.type === 'horizontal_l')).toBe(true);
    expect(mapping.primitives.some((p) => p.type === 'circle_radius')).toBe(true);
    expect(mapping.unsupportedConstraintIds).toEqual(['dx']);
  });

  test('solves horizontal + length via planegcs WASM', async () => {
    const result = await solveSketchPlanegcs(entities, [
      { id: 'h', kind: 'horizontal', entity: 0 },
      { id: 'fix', kind: 'fix', point: { entity: 0, point: 'start' }, x: 0, y: 0 },
      { id: 'len', kind: 'length', entity: 0, value: 10 },
    ]);
    const line = result.entities[0];
    if (line?.type !== 'line') throw new Error('expected line');
    expect(Math.abs(line.y2 - line.y1)).toBeLessThan(1e-6);
    expect(Math.hypot(line.x2 - line.x1, line.y2 - line.y1)).toBeCloseTo(10, 5);
  });

  // Direct LM solver coverage: this file is the scoped mutation-test
  // command's only route to cad/solve-sketch.ts (PLAN row 17), so the
  // solver's own behaviour is asserted here, not only via WASM.
  test('solveSketch levels, fixes and lengths the line, keeps radius', () => {
    const result = solveSketch(entities, [
      { id: 'h', kind: 'horizontal', entity: 0 },
      { id: 'fix', kind: 'fix', point: { entity: 0, point: 'start' }, x: 0, y: 0 },
      { id: 'len', kind: 'length', entity: 0, value: 10 },
      { id: 'rad', kind: 'radius', entity: 1, value: 5 },
    ]);
    expect(result.solved).toBe(true);
    expect(result.residualNorm).toBeLessThan(1e-9);
    expect(result.dof).toBe(2);
    expect(result.redundantConstraintIds).toEqual([]);
    expect(result.conflictingConstraintIds).toEqual([]);
    const line = result.entities[0];
    if (line?.type !== 'line') throw new Error('expected line');
    expect(line.x1).toBeCloseTo(0, 9);
    expect(line.y1).toBeCloseTo(0, 9);
    expect(line.x2).toBeCloseTo(10, 9);
    expect(line.y2).toBeCloseTo(0, 9);
    const circle = result.entities[1];
    if (circle?.type !== 'circle') throw new Error('expected circle');
    expect(circle.r).toBeCloseTo(5, 9);
    const length = { id: 'len', kind: 'length', entity: 0, value: 10 } as const;
    expect(measureDimension(entities, length)).toBeCloseTo(Math.hypot(10, 1), 12);
    const radius = { id: 'rad', kind: 'radius', entity: 1, value: 5 } as const;
    expect(measureDimension(entities, radius)).toBe(5);
  });
});
