import type { Rect } from './artboard-view';
import type { RepeatSpec } from './model';
import type { RepeatHandle } from './transform-system';

/** Handle positions a canvas overlay draws for a repeat group. */
export function repeatHandles(spec: RepeatSpec, bounds: Rect): RepeatHandle[] {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  switch (spec.mode) {
    case 'radial': {
      const radius = spec.radius || Math.max(bounds.width, bounds.height);
      const a = ((spec.angle - 90) * Math.PI) / 180;
      return [
        {
          id: 'radius',
          role: 'radius',
          point: { x: centre.x + radius, y: centre.y },
          value: radius,
        },
        {
          id: 'angle',
          role: 'angle',
          point: { x: centre.x + radius * Math.cos(a), y: centre.y + radius * Math.sin(a) },
          value: spec.angle,
        },
        { id: 'count', role: 'count', point: { x: centre.x, y: bounds.y - 16 }, value: spec.count },
      ];
    }
    case 'grid':
      return [
        {
          id: 'spacing-x',
          role: 'spacing-x',
          point: { x: bounds.x + bounds.width + spec.spacingX, y: centre.y },
          value: spec.spacingX,
        },
        {
          id: 'spacing-y',
          role: 'spacing-y',
          point: { x: centre.x, y: bounds.y + bounds.height + spec.spacingY },
          value: spec.spacingY,
        },
      ];
    case 'mirror': {
      const a = (spec.angle * Math.PI) / 180;
      const axisPoint = {
        x: centre.x + spec.mirrorOffset * Math.cos(a + Math.PI / 2),
        y: centre.y + spec.mirrorOffset * Math.sin(a + Math.PI / 2),
      };
      return [
        { id: 'axis', role: 'axis', point: axisPoint, value: spec.angle },
        {
          id: 'offset',
          role: 'offset',
          point: { x: axisPoint.x + 24 * Math.cos(a), y: axisPoint.y + 24 * Math.sin(a) },
          value: spec.mirrorOffset,
        },
      ];
    }
  }
}
