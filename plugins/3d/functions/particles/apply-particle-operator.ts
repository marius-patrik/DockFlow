import type { BlenderParticleSystem, BlenderSceneDocument } from '../scene-types';
import { applyGroomBrush } from './apply-groom-brush';
import { clamp } from './clamp';
import { convertEmitterToPointCloud } from './convert-emitter-to-point-cloud';
import { convertHairToCurves } from './convert-hair-to-curves';
import { defaultParticleSettings } from './default-particle-settings';
import { evaluateParticleSystem } from './evaluate-particle-system';
import { meshForParticleObject } from './mesh-for-particle-object';
import { nextId } from './next-id';
import { normalizeParticleSystems } from './normalize-particle-systems';
import { normalizeSettings } from './normalize-settings';
import type {
  ParticleOperator,
  ParticleOperatorOptions,
  ParticleOperatorResult,
} from './particle-operator-types';
import { requireSystem } from './require-system';
import { uniqueSystemName } from './unique-system-name';

export function applyParticleOperator(
  document: BlenderSceneDocument,
  operator: ParticleOperator,
  options: ParticleOperatorOptions = {},
): ParticleOperatorResult {
  normalizeParticleSystems(document);
  const systems = document.particleSystems as BlenderParticleSystem[];
  switch (operator) {
    case 'add': {
      const object = document.objects.find((candidate) => candidate.id === options.objectId);
      if (!object) throw new Error('Emitter object not found');
      if (!meshForParticleObject(object)) {
        throw new Error('Particle systems need a mesh or primitive emitter object');
      }
      const type = options.type === 'hair' ? 'hair' : 'emitter';
      const system: BlenderParticleSystem = {
        id: nextId('particles'),
        objectId: object.id,
        name: uniqueSystemName(
          document,
          options.name?.trim() || (type === 'hair' ? 'Hair' : 'ParticleSystem'),
        ),
        type,
        seed: Math.round(options.seed ?? 0),
        showViewport: true,
        showRender: true,
        settings: normalizeSettings(options.settings, type),
      };
      systems.push(system);
      return { system, message: `Added ${type} particle system ${system.name}` };
    }
    case 'remove': {
      const system = requireSystem(document, options);
      document.particleSystems = systems.filter((candidate) => candidate.id !== system.id);
      return { message: `Removed particle system ${system.name}` };
    }
    case 'duplicate': {
      const source = requireSystem(document, options);
      const copy: BlenderParticleSystem = {
        ...structuredClone(source),
        id: nextId('particles'),
        name: uniqueSystemName(document, source.name),
      };
      systems.push(copy);
      return { system: copy, message: `Duplicated particle system as ${copy.name}` };
    }
    case 'copyToSelected': {
      const source = requireSystem(document, options);
      const targets = (options.targetObjectIds ?? []).filter(
        (id) => id !== source.objectId && document.objects.some((object) => object.id === id),
      );
      if (!targets.length) throw new Error('No target objects to copy the particle system to');
      for (const targetId of targets) {
        systems.push({
          ...structuredClone(source),
          id: nextId('particles'),
          objectId: targetId,
          name: uniqueSystemName(document, source.name),
        });
      }
      return { message: `Copied ${source.name} to ${targets.length} object(s)` };
    }
    case 'rename': {
      const system = requireSystem(document, options);
      if (!options.name?.trim()) throw new Error('A name is required');
      system.name = uniqueSystemName(
        { ...document, particleSystems: systems.filter((s) => s.id !== system.id) },
        options.name.trim().slice(0, 200),
      );
      return { system, message: `Renamed particle system to ${system.name}` };
    }
    case 'setType': {
      const system = requireSystem(document, options);
      system.type = options.type === 'hair' ? 'hair' : 'emitter';
      system.settings = normalizeSettings(
        { ...defaultParticleSettings(system.type), ...system.settings },
        system.type,
      );
      if (system.type === 'emitter') delete system.groom;
      return { system, message: `${system.name} is now a ${system.type} system` };
    }
    case 'updateSettings': {
      const system = requireSystem(document, options);
      system.settings = normalizeSettings(
        { ...system.settings, ...(options.settings ?? {}) },
        system.type,
      );
      return { system, message: `Updated ${system.name} settings` };
    }
    case 'setSeed': {
      const system = requireSystem(document, options);
      system.seed = Math.round(clamp(options.seed ?? 0, -1000000, 1000000, 0));
      return { system, message: `${system.name} seed ${system.seed}` };
    }
    case 'toggleViewport': {
      const system = requireSystem(document, options);
      system.showViewport = !system.showViewport;
      return {
        system,
        message: `${system.name} viewport ${system.showViewport ? 'shown' : 'hidden'}`,
      };
    }
    case 'toggleRender': {
      const system = requireSystem(document, options);
      system.showRender = !system.showRender;
      return { system, message: `${system.name} render ${system.showRender ? 'shown' : 'hidden'}` };
    }
    case 'bake': {
      const system = requireSystem(document, options);
      const start = Math.floor(system.settings.frameStart);
      const end = Math.min(
        Math.ceil(
          Math.max(system.settings.frameEnd, system.settings.frameStart + system.settings.lifetime),
        ),
        start + 999,
      );
      const frames: number[] = [];
      for (let frame = start; frame <= end; frame++) {
        frames.push(
          evaluateParticleSystem(document, system, frame, { children: 'none' }).aliveCount,
        );
      }
      system.cache = { baked: true, frameStart: start, frameEnd: end, frames };
      return {
        system,
        message: `Baked ${system.name}: ${frames.length} frames (${start}–${end}), peak ${Math.max(0, ...frames)} alive`,
      };
    }
    case 'freeBake': {
      const system = requireSystem(document, options);
      delete system.cache;
      return { system, message: `Freed bake cache for ${system.name}` };
    }
    case 'groom': {
      const system = requireSystem(document, options);
      return { system, message: applyGroomBrush(document, system, options) };
    }
    case 'clearGroom': {
      const system = requireSystem(document, options);
      delete system.groom;
      return { system, message: `Cleared grooming on ${system.name}` };
    }
    case 'convertToCurves':
      return convertHairToCurves(document, requireSystem(document, options), options);
    case 'convertToPointCloud':
      return convertEmitterToPointCloud(document, requireSystem(document, options), options);
    default:
      throw new Error(`Unknown particle operator ${operator as string}`);
  }
}
