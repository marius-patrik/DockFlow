import type { Rect } from './artboard-view';
import { identityTransform } from './identity-transform';
import type { Vec } from './model';
import type { BoundsHandle, TransformSpec } from './selection-transform';

/**
 * Bounding-box drag maths: resize from a handle (dragging past the
 * opposite edge flips via negative scale), Alt = from centre, Shift =
 * proportional, Ctrl on a side handle = shear, rotate zone outside a
 * corner = rotation about the centre.
 */
export function boundingBoxTransform(
  bounds: Rect,
  handle: BoundsHandle | 'rotate',
  point: Vec,
  modifiers: {
    alt?: boolean | undefined;
    shift?: boolean | undefined;
    ctrl?: boolean | undefined;
    startPoint?: Vec | undefined;
  } = {},
): TransformSpec {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  if (handle === 'rotate') {
    const start = modifiers.startPoint ?? { x: bounds.x + bounds.width, y: bounds.y };
    const a0 = Math.atan2(start.y - centre.y, start.x - centre.x);
    const a1 = Math.atan2(point.y - centre.y, point.x - centre.x);
    return { ...identityTransform(), rotation: ((a1 - a0) * 180) / Math.PI };
  }
  if (modifiers.ctrl && (handle === 'n' || handle === 's' || handle === 'e' || handle === 'w')) {
    const horizontal = handle === 'n' || handle === 's';
    const delta = horizontal ? point.x - centre.x : point.y - centre.y;
    const extent = horizontal ? bounds.height : bounds.width;
    return {
      ...identityTransform(),
      shear: (Math.atan2(delta, Math.max(1, extent)) * 180) / Math.PI,
    };
  }
  const anchorX = handle.includes('w')
    ? bounds.x + bounds.width
    : handle.includes('e')
      ? bounds.x
      : centre.x;
  const anchorY = handle.includes('n')
    ? bounds.y + bounds.height
    : handle.includes('s')
      ? bounds.y
      : centre.y;
  const pivot = modifiers.alt ? centre : { x: anchorX, y: anchorY };
  let scaleX =
    handle === 'n' || handle === 's'
      ? 1
      : (point.x - pivot.x) /
        (handle.includes('w') ? bounds.x - pivot.x : bounds.x + bounds.width - pivot.x || 1);
  let scaleY =
    handle === 'e' || handle === 'w'
      ? 1
      : (point.y - pivot.y) /
        (handle.includes('n') ? bounds.y - pivot.y : bounds.y + bounds.height - pivot.y || 1);
  if (!Number.isFinite(scaleX)) scaleX = 1;
  if (!Number.isFinite(scaleY)) scaleY = 1;
  if (modifiers.shift && handle.length === 2) {
    const uniform = Math.max(Math.abs(scaleX), Math.abs(scaleY));
    scaleX = Math.sign(scaleX || 1) * uniform;
    scaleY = Math.sign(scaleY || 1) * uniform;
  }
  // applyTransformSpec scales about the centre; compensate so the anchor
  // (or centre with Alt) stays fixed.
  const dx = modifiers.alt ? 0 : pivot.x - (centre.x + (pivot.x - centre.x) * scaleX);
  const dy = modifiers.alt ? 0 : pivot.y - (centre.y + (pivot.y - centre.y) * scaleY);
  return { ...identityTransform(), dx, dy, scaleX, scaleY };
}
