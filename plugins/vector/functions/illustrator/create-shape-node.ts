import { createGeneratedNode } from './create-generated-node';
import type { Appearance, VectorNode } from './model';
import { normalizeLiveShape } from './normalize-live-shape';
import { KIND_SHAPE, type ShapeSpec } from './shapes';
import { clamp } from './shapes-clamp';
import { rad } from './shapes-rad';

/** Build a live shape node from dialog/drag values with current appearance. */
export function createShapeNode(
  spec: ShapeSpec,
  appearance: Appearance,
  makeId: () => string,
): VectorNode {
  const x = spec.x ?? 0;
  const y = spec.y ?? 0;
  const shape = KIND_SHAPE[spec.kind];
  if (shape) {
    let width = clamp(spec.width ?? 100, 0.01, 100000);
    let height = clamp(spec.height ?? 100, 0.01, 100000);
    if (spec.kind === 'line' && spec.length !== undefined) {
      width = spec.length * Math.cos(rad(spec.angle ?? 0));
      height = spec.length * Math.sin(rad(spec.angle ?? 0));
    }
    const live = normalizeLiveShape({
      cornerRadii:
        spec.cornerRadii ??
        (spec.cornerRadius !== undefined || spec.kind === 'rounded-rectangle'
          ? [
              spec.cornerRadius ?? 10,
              spec.cornerRadius ?? 10,
              spec.cornerRadius ?? 10,
              spec.cornerRadius ?? 10,
            ]
          : undefined),
      cornerTypes: spec.cornerTypes,
      cornerRadiusLinked: spec.cornerRadius !== undefined ? true : undefined,
      pieStart: spec.pieStart,
      pieEnd: spec.pieEnd,
      starInnerRatio: spec.kind === 'star' ? (spec.starInnerRatio ?? 0.5) : spec.starInnerRatio,
      rotation: spec.rotation,
    });
    return {
      kind: 'shape',
      id: makeId(),
      name: spec.kind,
      shape,
      x,
      y,
      width,
      height,
      sides:
        shape === 'polygon'
          ? clamp(Math.round(spec.sides ?? (spec.kind === 'star' ? 5 : 6)), 3, 1000)
          : undefined,
      live,
      appearance,
      visible: true,
      locked: false,
    };
  }
  return createGeneratedNode(spec, appearance, makeId);
}
