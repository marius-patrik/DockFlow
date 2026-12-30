import type { BlenderParticleType, BlenderSceneDocument, Vec3 } from '../scene-types';
import { clamp } from './clamp';
import { nextId } from './next-id';
import { normalizeSettings } from './normalize-settings';
import { PARTICLE_PARENT_CAP } from './particle-catalogue';

export function normalizeParticleSystems(document: BlenderSceneDocument): void {
  const raw = Array.isArray(document.particleSystems) ? document.particleSystems : [];
  const objectIds = new Set(document.objects.map((object) => object.id));
  const seen = new Set<string>();
  document.particleSystems = raw
    .filter(
      (system) =>
        system &&
        typeof system.id === 'string' &&
        typeof system.objectId === 'string' &&
        objectIds.has(system.objectId),
    )
    .slice(0, 512)
    .map((system) => {
      let id = system.id;
      while (seen.has(id)) id = nextId('particles');
      seen.add(id);
      const type: BlenderParticleType = system.type === 'hair' ? 'hair' : 'emitter';
      const settings = normalizeSettings(system.settings, type);
      const groom = system.groom
        ? {
            lengthScale: (Array.isArray(system.groom.lengthScale) ? system.groom.lengthScale : [])
              .slice(0, PARTICLE_PARENT_CAP)
              .map((value) => clamp(value, 0, 16, 1)),
            offsets: (Array.isArray(system.groom.offsets) ? system.groom.offsets : [])
              .slice(0, PARTICLE_PARENT_CAP)
              .map(
                (offset): Vec3 => [
                  clamp(offset?.[0] ?? 0, -1000, 1000, 0),
                  clamp(offset?.[1] ?? 0, -1000, 1000, 0),
                  clamp(offset?.[2] ?? 0, -1000, 1000, 0),
                ],
              ),
          }
        : undefined;
      // Mutate in place so held references (panel, operators) stay live.
      Object.assign(system, {
        id,
        objectId: system.objectId,
        name: (typeof system.name === 'string' && system.name.slice(0, 200)) || 'ParticleSystem',
        type,
        seed: Math.round(clamp(system.seed, -1000000, 1000000, 0)),
        showViewport: system.showViewport !== false,
        showRender: system.showRender !== false,
        settings,
        ...(groom && (groom.lengthScale.length || groom.offsets.length) ? { groom } : {}),
        ...(system.cache
          ? {
              cache: {
                baked: system.cache.baked === true,
                frameStart: clamp(system.cache.frameStart, -10000, 100000, settings.frameStart),
                frameEnd: clamp(system.cache.frameEnd, -10000, 100000, settings.frameEnd),
                frames: (Array.isArray(system.cache.frames) ? system.cache.frames : [])
                  .slice(0, 10000)
                  .map((value) => Math.max(0, Math.round(clamp(value, 0, 1e9, 0)))),
              },
            }
          : {}),
      });
      if (!groom || (!groom.lengthScale.length && !groom.offsets.length)) delete system.groom;
      return system;
    });
}
