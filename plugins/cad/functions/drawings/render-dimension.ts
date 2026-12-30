import type { CadDesign, CadDrawingDimension } from '../../cad-types';
import { arrow } from './arrow';
import { dimensionValue } from './dimension-value';
import type { DrawingPrimitive, Vec2 } from './drawing-types';
import type { ViewTransform } from './view-context';

export function renderDimension(
  dimension: CadDrawingDimension,
  transform: ViewTransform,
  design: CadDesign,
): DrawingPrimitive[] {
  const primitives: DrawingPrimitive[] = [];
  const offset = dimension.offsetMm ?? 10;
  const sheetPoints = dimension.points.map((point) => transform.projectToSheet(point));
  const { text } = dimensionValue(dimension, transform, design);

  const linear = (a: Vec2, b: Vec2, label: string, vertical: boolean) => {
    const lineA: Vec2 = vertical ? [a[0] - offset, a[1]] : [a[0], a[1] - offset];
    const lineB: Vec2 = vertical ? [b[0] - offset, b[1]] : [b[0], b[1] - offset];
    primitives.push(
      { kind: 'line', layer: 'DIMENSION', a, b: lineA, widthMm: 0.18 },
      { kind: 'line', layer: 'DIMENSION', a: b, b: lineB, widthMm: 0.18 },
      { kind: 'line', layer: 'DIMENSION', a: lineA, b: lineB, widthMm: 0.25 },
      arrow(lineA, [lineA[0] - lineB[0], lineA[1] - lineB[1]]),
      arrow(lineB, [lineB[0] - lineA[0], lineB[1] - lineA[1]]),
      {
        kind: 'text',
        layer: 'DIMENSION',
        at: [(lineA[0] + lineB[0]) / 2, (lineA[1] + lineB[1]) / 2 + 1.5],
        text: label,
        sizeMm: 3.2,
        anchor: 'middle',
      },
    );
  };

  switch (dimension.kind) {
    case 'linear-horizontal':
    case 'linear-aligned':
      linear(sheetPoints[0] ?? [0, 0], sheetPoints[1] ?? [0, 0], text, false);
      break;
    case 'linear-vertical':
      linear(sheetPoints[0] ?? [0, 0], sheetPoints[1] ?? [0, 0], text, true);
      break;
    case 'baseline':
      for (let i = 1; i < sheetPoints.length; i++) {
        const subDimension = {
          ...dimension,
          points: [dimension.points[0]!, dimension.points[i]!],
          offsetMm: offset + (i - 1) * 7,
        };
        primitives.push(
          ...renderDimension({ ...subDimension, kind: 'linear-horizontal' }, transform, design),
        );
      }
      break;
    case 'chain':
      for (let i = 1; i < sheetPoints.length; i++) {
        const subDimension = {
          ...dimension,
          points: [dimension.points[i - 1]!, dimension.points[i]!],
        };
        primitives.push(
          ...renderDimension({ ...subDimension, kind: 'linear-horizontal' }, transform, design),
        );
      }
      break;
    case 'ordinate': {
      const at = sheetPoints[1] ?? sheetPoints[0] ?? [0, 0];
      primitives.push(
        { kind: 'line', layer: 'DIMENSION', a: at, b: [at[0], at[1] - offset], widthMm: 0.18 },
        {
          kind: 'text',
          layer: 'DIMENSION',
          at: [at[0], at[1] - offset - 4],
          text,
          sizeMm: 3.2,
          anchor: 'middle',
        },
      );
      break;
    }
    case 'diameter':
    case 'radius': {
      const centre = sheetPoints[0] ?? [0, 0];
      const edge = sheetPoints[1] ?? [centre[0] + 10, centre[1]];
      const labelAt: Vec2 = [edge[0] + offset, edge[1] + offset];
      primitives.push(
        { kind: 'line', layer: 'DIMENSION', a: centre, b: edge, widthMm: 0.18 },
        { kind: 'line', layer: 'DIMENSION', a: edge, b: labelAt, widthMm: 0.18 },
        arrow(edge, [edge[0] - centre[0], edge[1] - centre[1]]),
        { kind: 'text', layer: 'DIMENSION', at: labelAt, text, sizeMm: 3.2 },
      );
      break;
    }
    case 'angle':
    case 'arc-length': {
      const vertex = sheetPoints[dimension.kind === 'angle' ? 1 : 0] ?? sheetPoints[0] ?? [0, 0];
      primitives.push(
        { kind: 'line', layer: 'DIMENSION', a: vertex, b: sheetPoints[0] ?? [0, 0], widthMm: 0.18 },
        {
          kind: 'line',
          layer: 'DIMENSION',
          a: vertex,
          b: sheetPoints[sheetPoints.length - 1] ?? [0, 0],
          widthMm: 0.18,
        },
        {
          kind: 'text',
          layer: 'DIMENSION',
          at: [vertex[0] + offset, vertex[1] + offset],
          text,
          sizeMm: 3.2,
        },
      );
      break;
    }
  }
  return primitives;
}
