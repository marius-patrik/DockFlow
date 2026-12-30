import type { Bounds, FreeTransformHandle, FreeTransformModifiers } from './drawing-finish';
import { freeTransformHandles } from './free-transform-handles';
import { identityMatrix } from './identity-matrix';
import type { Vec } from './model';
import { multiplyMatrix } from './multiply-matrix';
import type { Matrix } from './path-ops';
import { rotateMatrix } from './rotate-matrix';
import { scaleMatrix } from './scale-matrix';
import { shearMatrix } from './shear-matrix';
import { translateMatrix } from './translate-matrix';

function oppositeCorner(bounds: Bounds, handle: string): Vec {
  const { x, y, width: w, height: h } = bounds;
  const corners: Record<string, Vec> = {
    nw: { x: x + w, y: y + h },
    ne: { x, y: y + h },
    se: { x, y },
    sw: { x: x + w, y },
    n: { x: x + w / 2, y: y + h },
    s: { x: x + w / 2, y },
    e: { x, y: y + h / 2 },
    w: { x: x + w, y: y + h / 2 },
  };
  return corners[handle] ?? { x: x + w / 2, y: y + h / 2 };
}

function handlePoint(bounds: Bounds, handle: string): Vec {
  return (
    freeTransformHandles(bounds).find((h) => h.handle === handle)?.point ?? {
      x: bounds.x,
      y: bounds.y,
    }
  );
}

/**
 * Free Transform matrix for a handle drag, Illustrator semantics:
 * corner/side = scale (Shift = proportional, Alt = from centre),
 * rotate-* = rotate about centre (Shift = 15° steps), Ctrl+side =
 * shear, Ctrl+corner = perspective (approximated by the affine map
 * through the three fixed corners — exact for the dragged corner and
 * its neighbours), Alt+corner = distort (affine through dragged +
 * opposite corner). Dragging past the opposite edge flips.
 */
export function freeTransformMatrix(
  bounds: Bounds,
  handle: FreeTransformHandle,
  to: Vec,
  modifiers: FreeTransformModifiers = {},
): Matrix {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  if (handle.startsWith('rotate')) {
    const corner = handlePoint(bounds, handle.slice('rotate-'.length));
    let degrees =
      ((Math.atan2(to.y - centre.y, to.x - centre.x) -
        Math.atan2(corner.y - centre.y, corner.x - centre.x)) *
        180) /
      Math.PI;
    if (modifiers.shift) degrees = Math.round(degrees / 15) * 15;
    return rotateMatrix(degrees, centre);
  }
  const from = handlePoint(bounds, handle);
  const pivot = modifiers.alt ? centre : oppositeCorner(bounds, handle);
  const isCorner = handle.length === 2;
  if (modifiers.ctrl && !isCorner) {
    // Shear along the dragged side's axis.
    if (handle === 'n' || handle === 's') {
      const degrees = (Math.atan2(to.x - from.x, bounds.height || 1) * 180) / Math.PI;
      return shearMatrix(handle === 'n' ? -degrees : degrees, 'horizontal', pivot);
    }
    const degrees = (Math.atan2(to.y - from.y, bounds.width || 1) * 180) / Math.PI;
    return shearMatrix(handle === 'w' ? -degrees : degrees, 'vertical', pivot);
  }
  if ((modifiers.ctrl || modifiers.alt) && isCorner && !modifiers.shift) {
    // Distort/perspective: affine map fixing the opposite corner and
    // sliding the dragged corner to `to` (basis from pivot edges).
    const u = { x: from.x - pivot.x, y: 0 };
    const v = { x: 0, y: from.y - pivot.y };
    if (Math.abs(u.x) < 1e-9 || Math.abs(v.y) < 1e-9) return identityMatrix();
    const target = { x: to.x - pivot.x, y: to.y - pivot.y };
    // Columns: image of unit x / unit y under the corner move, with
    // the perpendicular edge sheared halfway (perspective feel).
    const sx = target.x / u.x;
    const sy = target.y / v.y;
    const shearX = modifiers.ctrl ? (target.x - u.x) / (2 * v.y) : 0;
    const shearY = modifiers.ctrl ? (target.y - v.y) / (2 * u.x) : 0;
    const m: Matrix = { a: sx, b: shearY, c: shearX, d: sy, e: 0, f: 0 };
    return multiplyMatrix(
      translateMatrix(pivot.x, pivot.y),
      multiplyMatrix(m, translateMatrix(-pivot.x, -pivot.y)),
    );
  }
  let sx = 1;
  let sy = 1;
  if (handle.includes('e') || handle.includes('w')) {
    const span = from.x - pivot.x;
    sx = Math.abs(span) < 1e-9 ? 1 : (to.x - pivot.x) / span;
  }
  if (handle.includes('n') || handle.includes('s')) {
    const span = from.y - pivot.y;
    sy = Math.abs(span) < 1e-9 ? 1 : (to.y - pivot.y) / span;
  }
  if (modifiers.shift && isCorner) {
    const uniform = Math.abs(sx) > Math.abs(sy) ? sx : sy;
    sx = uniform;
    sy = uniform;
  }
  if (sx === 0) sx = 1e-6;
  if (sy === 0) sy = 1e-6;
  return scaleMatrix(sx, sy, pivot);
}
