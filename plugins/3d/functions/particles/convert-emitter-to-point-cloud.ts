import type { BlenderObject, BlenderParticleSystem, BlenderSceneDocument } from '../scene-types';
import { evaluateParticleSystem } from './evaluate-particle-system';
import { nextId } from './next-id';
import type { ParticleOperatorOptions, ParticleOperatorResult } from './particle-operator-types';
import { uniqueObjectName } from './unique-object-name';

export function convertEmitterToPointCloud(
  document: BlenderSceneDocument,
  system: BlenderParticleSystem,
  options: ParticleOperatorOptions,
): ParticleOperatorResult {
  if (system.type !== 'emitter') {
    throw new Error('Convert to point cloud applies to emitter systems');
  }
  const evaluation = evaluateParticleSystem(
    document,
    system,
    options.frame ?? system.settings.frameStart + system.settings.lifetime / 2,
  );
  const emitter = document.objects.find((object) => object.id === system.objectId);
  const object: BlenderObject = {
    id: nextId('particle-cloud'),
    name: uniqueObjectName(document, `${system.name} Points`),
    kind: 'pointCloud',
    transform: emitter
      ? structuredClone(emitter.transform)
      : { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: emitter?.color ?? '#8a8f98',
    visible: true,
    pointCloud: {
      points: evaluation.particles.map((particle) => ({
        co: particle.position,
        radius: Math.max(0.001, particle.size),
        color: emitter?.color ?? '#ffffff',
      })),
      attributes: [
        {
          name: 'velocity',
          type: 'vector',
          values: evaluation.particles.map((particle) => particle.velocity),
        },
        {
          name: 'age',
          type: 'float',
          values: evaluation.particles.map((particle) => particle.age),
        },
        {
          name: 'lifetime',
          type: 'float',
          values: evaluation.particles.map((particle) => particle.lifetime),
        },
      ],
      displaySize: 1,
      showRadius: true,
    },
  };
  document.objects.push(object);
  return {
    system,
    createdObjectId: object.id,
    evaluation,
    message: `Converted ${evaluation.particles.length} particles to point cloud ${object.name}`,
  };
}
