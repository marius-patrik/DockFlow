import type { BlenderRigidBody } from './scene-types';

export function defaultRigidBody(objectId: string, type: 'active' | 'passive'): BlenderRigidBody {
  return {
    id: `body-${objectId}`,
    objectId,
    type,
    mass: 1,
    shape: 'box',
    friction: 0.5,
    restitution: 0.1,
    linearDamping: 0.04,
    angularDamping: 0.1,
    collisionMargin: 0.04,
    collisionGroups: [1],
    useDeactivation: false,
    deactivateLinearVelocity: 0.4,
    deactivateAngularVelocity: 0.5,
    startAsleep: false,
    kinematic: false,
    initialVelocity: [0, 0, 0],
    initialAngularVelocity: [0, 0, 0],
    collision: {
      damping: 0,
      friction: 0.5,
      stickiness: 0,
      thicknessOuter: 0.02,
      thicknessInner: 0.2,
      killParticles: false,
      absorption: 0,
    },
  };
}
