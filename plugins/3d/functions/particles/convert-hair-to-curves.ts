import type { BlenderObject, BlenderParticleSystem, BlenderSceneDocument } from '../scene-types';
import { evaluateParticleSystem } from './evaluate-particle-system';
import { nextId } from './next-id';
import type { ParticleOperatorOptions, ParticleOperatorResult } from './particle-operator-types';
import { uniqueObjectName } from './unique-object-name';

export function convertHairToCurves(
  document: BlenderSceneDocument,
  system: BlenderParticleSystem,
  options: ParticleOperatorOptions,
): ParticleOperatorResult {
  if (system.type !== 'hair') throw new Error('Convert to curves applies to hair systems');
  const evaluation = evaluateParticleSystem(
    document,
    system,
    options.frame ?? system.settings.frameStart,
  );
  const emitter = document.objects.find((object) => object.id === system.objectId);
  const object: BlenderObject = {
    id: nextId('hair-curves'),
    name: uniqueObjectName(document, `${system.name} Curves`),
    kind: 'curve',
    transform: emitter
      ? structuredClone(emitter.transform)
      : { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: emitter?.color ?? '#8a8f98',
    visible: true,
    curve: {
      splines: evaluation.strands.map((strand) => ({
        type: 'poly' as const,
        cyclic: false,
        order: 2,
        useEndpoint: true,
        points: strand.points.map((point, segment) => ({
          co: point,
          handleType: 'vector' as const,
          radius:
            strand.rootRadius +
            (strand.tipRadius - strand.rootRadius) *
              (segment / Math.max(1, strand.points.length - 1)),
          tilt: 0,
          weight: 1,
        })),
      })),
      resolutionU: 1,
      bevelDepth: system.settings.rootRadius,
      bevelResolution: 1,
      extrudeDepth: 0,
      fillCaps: false,
      twistMethod: 'minimum',
    },
  };
  document.objects.push(object);
  return {
    system,
    createdObjectId: object.id,
    evaluation,
    message: `Converted ${evaluation.strandCount} hair strands to curve object ${object.name}`,
  };
}
