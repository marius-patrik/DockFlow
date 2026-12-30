import type { BlenderPhysicsWorld } from './scene-types';

export function defaultPhysicsWorld(): BlenderPhysicsWorld {
  return {
    gravity: [0, -9.81, 0],
    stepsPerSecond: 60,
    solverIterations: 10,
    splitImpulse: true,
    timeScale: 1,
    frameStart: 1,
    frameEnd: 250,
    bodies: [],
    fields: [],
    constraints: [],
  };
}
