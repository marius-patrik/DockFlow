import { describe, expect, test } from 'bun:test';
import { inferenceGuides } from '../../../packages/client/src/lib/cad/sketch-inference';

describe('cad sketch inferencing guides (PLAN 70)', () => {
  test('horizontal and vertical axis guides snap the cursor onto the axis', () => {
    const horizontal = inferenceGuides({ anchor: [0, 0], cursor: [10, 0.2] });
    expect(horizontal[0]?.kind).toBe('horizontal');
    expect(horizontal[0]?.snapped).toEqual([10, 0]);
    const vertical = inferenceGuides({ anchor: [1, 1], cursor: [1.1, 9] });
    expect(vertical[0]?.kind).toBe('vertical');
    expect(vertical[0]?.snapped).toEqual([1, 9]);
  });

  test('outside tolerance and zero-length lines yield no guides', () => {
    expect(inferenceGuides({ anchor: [0, 0], cursor: [10, 10] })).toEqual([]);
    expect(inferenceGuides({ anchor: [2, 2], cursor: [2, 2] })).toEqual([]);
    expect(inferenceGuides({ anchor: [0, 0], cursor: [10, 0.2], toleranceDeg: 0.5 })).toEqual([]);
  });

  test('parallel and perpendicular guides derive from reference segments', () => {
    const references = [
      {
        id: 'edge-1',
        kind: 'segment' as const,
        from: [0, 0] as [number, number],
        to: [1, 1] as [number, number],
      },
    ];
    const parallel = inferenceGuides({ anchor: [0, 5], cursor: [10, 15.1], references });
    expect(parallel[0]).toMatchObject({ kind: 'parallel', referenceId: 'edge-1' });
    const perpendicular = inferenceGuides({ anchor: [0, 5], cursor: [10, -4.9], references });
    expect(perpendicular[0]).toMatchObject({ kind: 'perpendicular', referenceId: 'edge-1' });
  });

  test('tangent guide fires when the line grazes a reference circle', () => {
    // Line y=5 is tangent to the circle centred (5,0) radius 5.
    const guides = inferenceGuides({
      anchor: [0, 5],
      cursor: [10, 5.05],
      references: [{ id: 'bore', kind: 'circle', center: [5, 0], radius: 5 }],
    });
    const tangent = guides.find((guide) => guide.kind === 'tangent');
    expect(tangent?.referenceId).toBe('bore');
    expect(tangent?.deviationDeg).toBeLessThan(1);
    // A line through the centre is not tangent.
    const secant = inferenceGuides({
      anchor: [0, 0],
      cursor: [10, 0],
      references: [{ id: 'bore', kind: 'circle', center: [5, 0], radius: 5 }],
    });
    expect(secant.some((guide) => guide.kind === 'tangent')).toBe(false);
  });

  test('guides sort tightest deviation first', () => {
    const guides = inferenceGuides({
      anchor: [0, 0],
      cursor: [10, 0.05],
      references: [{ id: 'nearly-flat', kind: 'segment', from: [0, 0], to: [10, 0.4] }],
    });
    expect(guides.length).toBeGreaterThanOrEqual(2);
    expect(guides[0]?.kind).toBe('horizontal');
    const deviations = guides.map((guide) => guide.deviationDeg);
    expect(deviations).toEqual([...deviations].sort((a, b) => a - b));
  });
});
