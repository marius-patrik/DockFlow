import type { EffectBounds } from './effects';
import type { RepeatSpec } from './model';
import { multiplyMatrix } from './multiply-matrix';
import type { Matrix } from './path-ops';
import { reflectMatrix } from './reflect-matrix';
import { rotateMatrix } from './rotate-matrix';
import { translateMatrix } from './translate-matrix';

/** Instance transforms for a repeat over the source bounds. */
export function repeatTransforms(spec: RepeatSpec, bounds: EffectBounds): Matrix[] {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  if (spec.mode === 'grid') {
    const matrices: Matrix[] = [];
    for (let row = 0; row < spec.rows; row++) {
      for (let col = 0; col < spec.columns; col++) {
        matrices.push(
          translateMatrix(
            col * (bounds.width + spec.spacingX),
            row * (bounds.height + spec.spacingY),
          ),
        );
      }
    }
    return matrices;
  }
  if (spec.mode === 'mirror') {
    const rad = (spec.angle * Math.PI) / 180;
    const axisPoint = {
      x: centre.x + Math.cos(rad) * spec.mirrorOffset,
      y: centre.y + Math.sin(rad) * spec.mirrorOffset,
    };
    // Reflect across the axis line: rotate to axis, flip, rotate back.
    const mirror = multiplyMatrix(
      translateMatrix(axisPoint.x, axisPoint.y),
      multiplyMatrix(
        rotateMatrix(spec.angle, { x: 0, y: 0 }),
        multiplyMatrix(
          reflectMatrix('vertical', { x: 0, y: 0 }),
          multiplyMatrix(
            rotateMatrix(-spec.angle, { x: 0, y: 0 }),
            translateMatrix(-axisPoint.x, -axisPoint.y),
          ),
        ),
      ),
    );
    return [{ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, mirror];
  }
  const matrices: Matrix[] = [];
  const count = Math.max(1, Math.round(spec.count));
  for (let i = 0; i < count; i++) {
    const angle = count === 1 ? 0 : (spec.angle / (spec.angle >= 360 ? count : count - 1 || 1)) * i;
    const shift =
      spec.radius > 0 ? translateMatrix(spec.radius, 0) : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    matrices.push(multiplyMatrix(rotateMatrix(angle, centre), shift));
  }
  return matrices;
}
