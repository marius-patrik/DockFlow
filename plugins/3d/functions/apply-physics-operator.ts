import { defaultForceField } from './default-force-field';
import { defaultRigidBody } from './default-rigid-body';
import { defaultRigidConstraint } from './default-rigid-constraint';
import { evaluatePhysics } from './evaluate-physics';
import { normalizePhysics } from './normalize-physics';
import {
  PHYSICS_PRESETS,
  type PhysicsOperator,
  type PhysicsOperatorOptions,
  type PhysicsOperatorResult,
} from './physics';
import type { BlenderPhysicsWorld, BlenderSceneDocument, Vec3 } from './scene-types';

function bakeFrames(document: BlenderSceneDocument, world: BlenderPhysicsWorld) {
  const frames: Array<{ frame: number; positions: Record<string, Vec3>; hash: string }> = [];
  for (let frame = world.frameStart; frame <= world.frameEnd; frame++) {
    const evaluation = evaluatePhysics(document, frame);
    const positions: Record<string, Vec3> = {};
    for (const body of evaluation.bodies) positions[body.objectId] = body.position;
    const hash = Object.entries(positions)
      .map(([id, pos]) => `${id}:${pos.map((value) => value.toFixed(4)).join(',')}`)
      .join('|');
    frames.push({ frame, positions, hash });
    if (frames.length >= 10000) break;
  }
  return frames;
}

export function applyPhysicsOperator(
  document: BlenderSceneDocument,
  operator: PhysicsOperator,
  options: PhysicsOperatorOptions = {},
): PhysicsOperatorResult {
  const world = normalizePhysics(document);
  const requireObject = (id?: string) => {
    const object = document.objects.find((candidate) => candidate.id === id);
    if (!object) throw new Error('Object not found');
    return object;
  };
  switch (operator) {
    case 'addBody':
    case 'addActive':
    case 'addPassive': {
      const object = requireObject(options.objectId);
      const type = operator === 'addPassive' ? 'passive' : (options.bodyType ?? 'active');
      world.bodies = world.bodies.filter((body) => body.objectId !== object.id);
      world.bodies.push(defaultRigidBody(object.id, type));
      return { message: `${type} rigid body added to ${object.name}` };
    }
    case 'removeBody': {
      const object = requireObject(options.objectId);
      world.bodies = world.bodies.filter((body) => body.objectId !== object.id);
      return { message: `Rigid body removed from ${object.name}` };
    }
    case 'copyFromActive': {
      const source = world.bodies.find((body) => body.objectId === options.objectId);
      if (!source) throw new Error('Source object has no rigid body');
      for (const targetId of options.targetObjectIds ?? []) {
        requireObject(targetId);
        world.bodies = world.bodies.filter((body) => body.objectId !== targetId);
        world.bodies.push({
          ...structuredClone(source),
          id: `body-${targetId}`,
          objectId: targetId,
        });
      }
      return { message: `Physics copied to ${(options.targetObjectIds ?? []).length} objects` };
    }
    case 'updateBody': {
      const body = world.bodies.find((candidate) => candidate.objectId === options.objectId);
      if (!body) throw new Error('Object has no rigid body');
      Object.assign(body, options.body ?? {});
      normalizePhysics(document);
      return { message: 'Rigid body updated' };
    }
    case 'applyPreset': {
      const body = world.bodies.find((candidate) => candidate.objectId === options.objectId);
      const preset = PHYSICS_PRESETS[options.preset ?? ''];
      if (!body || !preset) throw new Error('Body or preset not found');
      Object.assign(body, preset);
      return { message: `${options.preset} preset applied` };
    }
    case 'addField': {
      const object = requireObject(options.objectId);
      const field = defaultForceField(object.id, options.fieldType ?? 'force');
      field.id = `${field.id}-${world.fields.length + 1}`;
      world.fields.push(field);
      return { message: `${field.type} force field added to ${object.name}` };
    }
    case 'removeField':
      world.fields = world.fields.filter((field) => field.id !== options.fieldId);
      return { message: 'Force field removed' };
    case 'updateField': {
      const field = world.fields.find((candidate) => candidate.id === options.fieldId);
      if (!field) throw new Error('Force field not found');
      Object.assign(field, options.field ?? {});
      normalizePhysics(document);
      return { message: 'Force field updated' };
    }
    case 'addConstraint': {
      const a = requireObject(options.objectId);
      const b = requireObject(options.objectB);
      const constraint = defaultRigidConstraint(a.id, b.id, options.constraintType ?? 'fixed');
      constraint.id = `${constraint.id}-${world.constraints.length + 1}`;
      world.constraints.push(constraint);
      return { message: `${constraint.type} constraint added` };
    }
    case 'removeConstraint':
      world.constraints = world.constraints.filter(
        (constraint) => constraint.id !== options.constraintId,
      );
      return { message: 'Constraint removed' };
    case 'updateConstraint': {
      const constraint = world.constraints.find(
        (candidate) => candidate.id === options.constraintId,
      );
      if (!constraint) throw new Error('Constraint not found');
      Object.assign(constraint, options.constraint ?? {});
      normalizePhysics(document);
      return { message: 'Constraint updated' };
    }
    case 'updateWorld': {
      const {
        bodies: _b,
        fields: _f,
        constraints: _c,
        cache: _cache,
        ...rest
      } = options.world ?? {};
      Object.assign(world, rest);
      normalizePhysics(document);
      return { message: 'Physics world updated' };
    }
    case 'bake': {
      const frames = bakeFrames(document, world);
      // bakeFrames re-normalises the document; write to the live world.
      const live = normalizePhysics(document);
      live.cache = { baked: true, frameStart: live.frameStart, frameEnd: live.frameEnd, frames };
      return {
        message: `Baked ${frames.length} frames`,
        evaluation: evaluatePhysics(document, world.frameEnd),
      };
    }
    case 'freeBake':
      delete world.cache;
      return { message: 'Physics bake freed' };
    case 'bakeToKeyframes': {
      const frames = bakeFrames(document, world).map(({ frame, positions }) => ({
        frame,
        positions,
      }));
      return { message: `Baked ${frames.length} keyframe sets`, keyframes: frames };
    }
    default:
      throw new Error(`Unknown physics operator ${operator}`);
  }
}
