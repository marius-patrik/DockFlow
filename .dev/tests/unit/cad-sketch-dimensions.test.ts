import { describe, expect, test } from 'bun:test';
import { autoDimension } from '../../../packages/client/src/lib/cad/auto-dimension';
import { constraintGlyphs } from '../../../packages/client/src/lib/cad/constraint-glyphs';
import { dimensionFromExpression } from '../../../packages/client/src/lib/cad/dimension-from-expression';
import { dimensionPlacement } from '../../../packages/client/src/lib/cad/dimension-placement';
import { formatDimensionValue } from '../../../packages/client/src/lib/cad/format-dimension-value';
import { inferConstraints } from '../../../packages/client/src/lib/cad/infer-constraints';
import { measureDimensions } from '../../../packages/client/src/lib/cad/measure-dimensions';
import { ordinateDimensions } from '../../../packages/client/src/lib/cad/ordinate-dimensions';
import { toggleRadiusDiameter } from '../../../packages/client/src/lib/cad/toggle-radius-diameter';
import type { CadConstraint, CadSketchEntity } from '../../../packages/client/src/lib/cad-types';

const rect: CadSketchEntity[] = [
  { type: 'line', x1: 0, y1: 0, x2: 40, y2: 0 },
  { type: 'line', x1: 40, y1: 0, x2: 40, y2: 20 },
  { type: 'line', x1: 40, y1: 20, x2: 0, y2: 20 },
  { type: 'line', x1: 0, y1: 20, x2: 0, y2: 0 },
  { type: 'circle', cx: 20, cy: 10, r: 5 },
];

describe('cad sketch dimensions (slice 27)', () => {
  test('format: precision, trailing zeros, units, prefixes, driven', () => {
    expect(formatDimensionValue(40)).toBe('40');
    expect(formatDimensionValue(40.5, { precision: 2, trailingZeros: true })).toBe('40.50');
    expect(formatDimensionValue(25.4, { unit: 'in' })).toBe('1 in');
    expect(formatDimensionValue(10, { kind: 'diameter' })).toBe('⌀10');
    expect(formatDimensionValue(5, { kind: 'radius', driven: true })).toBe('(R5)');
    expect(formatDimensionValue(45, { kind: 'angle' })).toBe('45°');
  });

  test('measure driving/driven + radius-diameter toggle', () => {
    const constraints: CadConstraint[] = [
      { id: 'd1', kind: 'length', entity: 0, value: 40 },
      { id: 'd2', kind: 'diameter', entity: 4, value: 12, driven: true },
      { id: 'c1', kind: 'horizontal', entity: 0 },
    ];
    const measured = measureDimensions(rect, constraints);
    expect(measured).toHaveLength(2);
    expect(measured[0]!.satisfied).toBe(true);
    expect(measured[1]!.measured).toBe(10);
    expect(measured[1]!.formatted).toBe('(⌀10)');
    const toggled = toggleRadiusDiameter(constraints[1]!);
    expect(toggled.kind).toBe('radius');
    if (toggled.kind === 'radius') expect(toggled.value).toBe(6);
  });

  test('expression entry with parameters and units', () => {
    const result = dimensionFromExpression('width / 2 + 1in', { width: 40 });
    expect(result.value).toBeCloseTo(45.4);
    expect(result.dependencies).toContain('width');
    expect(() => dimensionFromExpression('nope + 1')).toThrow();
  });

  test('ordinate dimensions sorted from datum with leaders', () => {
    const ordinates = ordinateDimensions(rect, [0, 0], 'x');
    expect(ordinates.map((o) => o.value)).toEqual([0, 0, 20, 40, 40]);
    expect(ordinates[4]!.leader[1]![0]).toBe(40);
    const y = ordinateDimensions(rect, [0, 0], 'y');
    expect(y.map((o) => o.value)).toEqual([0, 0, 10, 20, 20]);
  });

  test('placement geometry: offset line, extensions, radial leader', () => {
    const length: CadConstraint = { id: 'd1', kind: 'length', entity: 0, value: 40 };
    const placed = dimensionPlacement(rect, length, 10);
    expect(placed?.line).toEqual([
      [0, 10],
      [40, 10],
    ]);
    expect(placed?.extensions).toHaveLength(2);
    expect(placed?.textAnchor).toEqual([20, 10]);
    const diameter: CadConstraint = { id: 'd2', kind: 'diameter', entity: 4, value: 10 };
    const radial = dimensionPlacement(rect, diameter, 0);
    expect(radial?.leaderOrientation).toBe('radial');
    expect(radial?.line).toEqual([
      [15, 10],
      [25, 10],
    ]);
  });

  test('auto-dimension fully constrains rect + circle, skips existing', () => {
    const generated = autoDimension(rect, [{ id: 'keep', kind: 'length', entity: 0, value: 40 }]);
    const kinds = generated.map((c) => c.kind);
    expect(kinds).toContain('fix');
    expect(kinds).toContain('diameter');
    expect(kinds.filter((k) => k === 'horizontal')).toHaveLength(2);
    expect(kinds.filter((k) => k === 'vertical')).toHaveLength(2);
    // entity 0 length already constrained: only 3 generated lengths
    expect(generated.filter((c) => c.kind === 'length')).toHaveLength(3);
    const diameter = generated.find((c) => c.kind === 'diameter');
    if (diameter?.kind === 'diameter') expect(diameter.value).toBe(10);
  });

  test('glyphs placed with hover highlight entities', () => {
    const glyphs = constraintGlyphs(rect, [
      { id: 'c1', kind: 'horizontal', entity: 0 },
      { id: 'c2', kind: 'diameter', entity: 4, value: 10 },
    ]);
    expect(glyphs[0]!.glyph).toBe('—');
    expect(glyphs[0]!.position).toEqual([20, 0]);
    expect(glyphs[1]!.glyph).toBe('⌀');
    expect(glyphs[1]!.highlightEntities).toEqual([4]);
  });

  test('inference: coincident, parallel, tangent, equal, concentric', () => {
    const inferred = inferConstraints(rect);
    const kinds = inferred.map((i) => i.constraint.kind);
    expect(kinds).toContain('coincident');
    expect(kinds).toContain('parallel');
    expect(kinds).toContain('perpendicular');
    expect(kinds).toContain('horizontal');
    const tangent: CadSketchEntity[] = [
      { type: 'line', x1: -10, y1: 5, x2: 10, y2: 5 },
      { type: 'circle', cx: 0, cy: 0, r: 5 },
      { type: 'circle', cx: 0, cy: 0, r: 5 },
    ];
    const kinds2 = inferConstraints(tangent).map((i) => i.constraint.kind);
    expect(kinds2).toContain('tangent');
    expect(kinds2).toContain('concentric');
    expect(kinds2).toContain('equal');
  });
});
