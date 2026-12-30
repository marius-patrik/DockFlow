import { describe, expect, test } from 'bun:test';
import { applyPhysicsOperator } from '../../../packages/client/src/lib/blender/apply-physics-operator';
import { defaultForceField } from '../../../packages/client/src/lib/blender/default-force-field';
import { defaultPhysicsWorld } from '../../../packages/client/src/lib/blender/default-physics-world';
import { defaultRigidBody } from '../../../packages/client/src/lib/blender/default-rigid-body';
import { evaluatePhysics } from '../../../packages/client/src/lib/blender/evaluate-physics';
import { forceFieldAcceleration } from '../../../packages/client/src/lib/blender/force-field-acceleration';
import { normalizePhysics } from '../../../packages/client/src/lib/blender/normalize-physics';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';

function sceneWithBody(y = 5) {
  const document = defaultSceneDocument();
  const cube = document.objects[0];
  if (!cube) throw new Error('cube');
  cube.transform.position = [0, y, 0];
  document.physics = defaultPhysicsWorld();
  document.physics.bodies.push(defaultRigidBody('cube', 'active'));
  return document;
}

describe('blender physics', () => {
  test('gravity drops an active body deterministically', () => {
    const document = sceneWithBody();
    const first = evaluatePhysics(document, 25);
    const second = evaluatePhysics(document, 25);
    expect(first.bodies[0]?.position[1]).toBeLessThan(5);
    expect(first.bodies[0]?.position).toEqual(second.bodies[0]?.position);
    expect(first.steps).toBe(60);
  });

  test('passive body catches a falling body', () => {
    const document = sceneWithBody(3);
    document.objects.push({
      id: 'floor',
      name: 'Floor',
      kind: 'primitive',
      primitive: 'cube',
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [2, 2, 2] },
      color: '#888888',
      visible: true,
    });
    document.physics?.bodies.push({ ...defaultRigidBody('floor', 'passive'), shape: 'sphere' });
    const evaluation = evaluatePhysics(document, 120);
    const cube = evaluation.bodies.find((body) => body.objectId === 'cube');
    const floor = evaluation.bodies.find((body) => body.objectId === 'floor');
    expect(floor?.position).toEqual([0, 0, 0]);
    expect(cube?.position[1]).toBeGreaterThan(0);
    expect(cube?.position[1]).toBeLessThan(3);
  });

  test('force fields: wind, vortex, falloff, drag', () => {
    const wind = {
      ...defaultForceField('light', 'wind'),
      strength: 2,
      direction: [1, 0, 0] as [number, number, number],
    };
    expect(forceFieldAcceleration(wind, [0, 0, 0], [5, 0, 0], [0, 0, 0], 1)[0]).toBeCloseTo(2);
    const capped = { ...wind, maxDistance: 2 };
    expect(forceFieldAcceleration(capped, [0, 0, 0], [5, 0, 0], [0, 0, 0], 1)).toEqual([0, 0, 0]);
    const drag = { ...defaultForceField('light', 'drag'), strength: 0.5 };
    expect(forceFieldAcceleration(drag, [0, 0, 0], [0, 0, 0], [2, 0, 0], 1)[0]).toBeCloseTo(-1);
    const vortex = defaultForceField('light', 'vortex');
    const tangential = forceFieldAcceleration(vortex, [0, 0, 0], [1, 0, 0], [0, 0, 0], 1);
    expect(Math.abs(tangential[0])).toBeLessThan(0.001);
    expect(Math.abs(tangential[1])).toBeGreaterThan(0.5);
  });

  test('fixed constraint holds pair distance; breakable reports', () => {
    const document = sceneWithBody(5);
    document.objects.push({
      id: 'ball',
      name: 'Ball',
      kind: 'primitive',
      primitive: 'sphere',
      transform: { position: [2, 5, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      color: '#888888',
      visible: true,
    });
    document.physics?.bodies.push(defaultRigidBody('ball', 'active'));
    applyPhysicsOperator(document, 'addConstraint', {
      objectId: 'cube',
      objectB: 'ball',
      constraintType: 'fixed',
    });
    const evaluation = evaluatePhysics(document, 49);
    const [a, b] = evaluation.bodies;
    const distance = Math.hypot(
      (b?.position[0] ?? 0) - (a?.position[0] ?? 0),
      (b?.position[1] ?? 0) - (a?.position[1] ?? 0),
    );
    expect(distance).toBeCloseTo(2, 1);
    const constraint = document.physics?.constraints[0];
    if (constraint) {
      constraint.breakable = true;
      constraint.breakingThreshold = 0.0001;
      const body = document.physics?.bodies[1];
      if (body) body.initialVelocity = [50, 0, 0];
    }
    expect(evaluatePhysics(document, 49).brokenConstraints.length).toBe(1);
  });

  test('operators: add, preset, field, bake, free, copy', () => {
    const document = defaultSceneDocument();
    applyPhysicsOperator(document, 'addActive', { objectId: 'cube' });
    applyPhysicsOperator(document, 'applyPreset', { objectId: 'cube', preset: 'bouncy' });
    expect(document.physics?.bodies[0]?.restitution).toBe(0.9);
    applyPhysicsOperator(document, 'addField', { objectId: 'light', fieldType: 'wind' });
    expect(document.physics?.fields[0]?.type).toBe('wind');
    const world = document.physics;
    if (world) world.frameEnd = 10;
    const baked = applyPhysicsOperator(document, 'bake');
    expect(document.physics?.cache?.frames.length).toBe(10);
    expect(baked.evaluation?.frame).toBe(10);
    applyPhysicsOperator(document, 'freeBake');
    expect(document.physics?.cache).toBeUndefined();
    applyPhysicsOperator(document, 'copyFromActive', {
      objectId: 'cube',
      targetObjectIds: ['light'],
    });
    expect(document.physics?.bodies.some((body) => body.objectId === 'light')).toBe(true);
  });

  test('junk normalisation drops unknown objects and clamps', () => {
    const document = defaultSceneDocument();
    document.physics = {
      ...defaultPhysicsWorld(),
      stepsPerSecond: 99999,
      bodies: [
        { ...defaultRigidBody('ghost', 'active') },
        { ...defaultRigidBody('cube', 'active'), mass: -5, collisionGroups: [1, 99, 1] },
      ],
    };
    const world = normalizePhysics(document);
    expect(world.stepsPerSecond).toBe(1000);
    expect(world.bodies.length).toBe(1);
    expect(world.bodies[0]?.mass).toBe(0.001);
    expect(world.bodies[0]?.collisionGroups).toEqual([1]);
  });

  test('sleep deactivation stops a slow body', () => {
    const document = sceneWithBody(5);
    const world = document.physics;
    if (world) {
      world.gravity = [0, 0, 0];
      const body = world.bodies[0];
      if (body) {
        body.useDeactivation = true;
        body.initialVelocity = [0.1, 0, 0];
      }
    }
    const evaluation = evaluatePhysics(document, 120);
    expect(evaluation.bodies[0]?.sleeping).toBe(true);
  });
});
