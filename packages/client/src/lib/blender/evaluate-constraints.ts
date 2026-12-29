import type { BlenderConstraint, BlenderObject, BlenderTransform, Vec3 } from './scene-types';

/** Constraint stack evaluation (slice 3, parity §3). World-space core:
 * copy/limit/damped-track with per-axis masks + influence, evaluated in
 * stack order against target objects' evaluated transforms (cycle-safe).
 * Server authoritative; client echoes with the same pure code. */

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpVec = (a: Vec3, b: Vec3, t: number, axes: [boolean, boolean, boolean]): Vec3 =>
  a.map((v, i) => (axes[i] ? lerp(v, b[i] as number, t) : v)) as Vec3;
const clampVec = (a: Vec3, min: Vec3, max: Vec3, axes: [boolean, boolean, boolean]): Vec3 =>
  a.map((v, i) =>
    axes[i] ? Math.min(Math.max(v, min[i] as number), max[i] as number) : v,
  ) as Vec3;

function dampedTrackRotation(from: Vec3, to: Vec3): Vec3 {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  // Object -Z faces target (Blender camera/light convention).
  return [Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(-dx, -dz), 0];
}

export function evaluateTransform(
  object: BlenderObject,
  objects: BlenderObject[],
  seen: Set<string> = new Set(),
): BlenderTransform {
  let transform: BlenderTransform = {
    position: [...object.transform.position] as Vec3,
    rotation: [...object.transform.rotation] as Vec3,
    scale: [...object.transform.scale] as Vec3,
  };
  if (seen.has(object.id)) return transform;
  seen.add(object.id);
  for (const constraint of object.constraints ?? []) {
    if (!constraint.enabled) continue;
    const influence = Math.max(0, Math.min(1, constraint.influence));
    const target = constraint.targetId
      ? objects.find((o) => o.id === constraint.targetId)
      : undefined;
    const targetTransform = target ? evaluateTransform(target, objects, seen) : null;
    switch (constraint.type) {
      case 'copyLocation':
        if (targetTransform)
          transform.position = lerpVec(
            transform.position,
            targetTransform.position,
            influence,
            constraint.axes,
          );
        break;
      case 'copyRotation':
        if (targetTransform)
          transform.rotation = lerpVec(
            transform.rotation,
            targetTransform.rotation,
            influence,
            constraint.axes,
          );
        break;
      case 'copyScale':
        if (targetTransform)
          transform.scale = lerpVec(
            transform.scale,
            targetTransform.scale,
            influence,
            constraint.axes,
          );
        break;
      case 'copyTransforms':
        if (targetTransform) {
          transform = {
            position: lerpVec(
              transform.position,
              targetTransform.position,
              influence,
              constraint.axes,
            ),
            rotation: lerpVec(
              transform.rotation,
              targetTransform.rotation,
              influence,
              constraint.axes,
            ),
            scale: lerpVec(transform.scale, targetTransform.scale, influence, constraint.axes),
          };
        }
        break;
      case 'limitLocation':
        transform.position = lerpVec(
          transform.position,
          clampVec(
            transform.position,
            constraint.min ?? transform.position,
            constraint.max ?? transform.position,
            constraint.axes,
          ),
          influence,
          [true, true, true],
        );
        break;
      case 'limitRotation':
        transform.rotation = lerpVec(
          transform.rotation,
          clampVec(
            transform.rotation,
            constraint.min ?? transform.rotation,
            constraint.max ?? transform.rotation,
            constraint.axes,
          ),
          influence,
          [true, true, true],
        );
        break;
      case 'limitScale':
        transform.scale = lerpVec(
          transform.scale,
          clampVec(
            transform.scale,
            constraint.min ?? transform.scale,
            constraint.max ?? transform.scale,
            constraint.axes,
          ),
          influence,
          [true, true, true],
        );
        break;
      case 'dampedTrack':
        if (targetTransform)
          transform.rotation = lerpVec(
            transform.rotation,
            dampedTrackRotation(transform.position, targetTransform.position),
            influence,
            constraint.axes,
          );
        break;
    }
  }
  return transform;
}

export const defaultConstraint = (
  type: BlenderConstraint['type'],
  id: string,
  targetId: string | null,
): BlenderConstraint => {
  const base = {
    id,
    name: type.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
    enabled: true,
    influence: 1,
    axes: [true, true, true] as [boolean, boolean, boolean],
    targetId,
  };
  switch (type) {
    case 'limitLocation':
      return { ...base, type, min: [-5, -5, -5], max: [5, 5, 5] };
    case 'limitRotation':
      return {
        ...base,
        type,
        min: [-Math.PI, -Math.PI, -Math.PI],
        max: [Math.PI, Math.PI, Math.PI],
      };
    case 'limitScale':
      return { ...base, type, min: [0.1, 0.1, 0.1], max: [10, 10, 10] };
    default:
      return { ...base, type };
  }
};
