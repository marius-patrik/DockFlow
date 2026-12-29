import { describe, expect, test } from 'bun:test';
import { planegcsPrimitives } from '../../../packages/client/src/lib/cad/planegcs-primitives';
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
});
