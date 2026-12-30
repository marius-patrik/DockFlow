import type { BlenderRigidConstraint, BlenderRigidConstraintType } from './scene-types';

export function defaultRigidConstraint(
  objectA: string,
  objectB: string,
  type: BlenderRigidConstraintType,
): BlenderRigidConstraint {
  return {
    id: `constraint-${objectA}-${objectB}-${type}`,
    name: `${type} constraint`,
    type,
    objectA,
    objectB,
    enabled: true,
    breakable: false,
    breakingThreshold: 10,
    collideConnected: false,
    limitMin: -1,
    limitMax: 1,
    springStiffness: 10,
    springDamping: 0.5,
    motorSpeed: 1,
    motorTorque: 1,
  };
}
