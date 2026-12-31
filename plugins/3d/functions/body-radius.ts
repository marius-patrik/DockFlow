import type { BlenderCollisionShape, BlenderObject, BlenderRigidBody, Vec3 } from './scene-types';

/** Bounding-sphere radius from shape + object scale. */
export function bodyRadius(object: BlenderObject, body: BlenderRigidBody): number {
  const [sx, sy, sz] = object.transform.scale.map((value) => Math.abs(value) || 1) as Vec3;
  const extents: Record<BlenderCollisionShape, number> = {
    box: Math.sqrt(sx * sx + sy * sy + sz * sz) / 2,
    sphere: Math.max(sx, sy, sz) / 2,
    capsule: Math.max(sx, sz) / 2 + sy / 2,
    cylinder: Math.sqrt(Math.max(sx, sz) ** 2 + sy * sy) / 2,
    cone: Math.sqrt(Math.max(sx, sz) ** 2 + sy * sy) / 2,
    convexHull: Math.sqrt(sx * sx + sy * sy + sz * sz) / 2,
    mesh: Math.sqrt(sx * sx + sy * sy + sz * sz) / 2,
    compound: Math.sqrt(sx * sx + sy * sy + sz * sz) / 2,
  };
  return Math.max(0.01, extents[body.shape] + body.collisionMargin);
}
