import type { BlenderParticleSystem } from '../scene-types';

export function birthFrame(system: BlenderParticleSystem, index: number): number {
  const { settings } = system;
  if (system.type === 'hair') return settings.frameStart;
  const span = settings.frameEnd - settings.frameStart;
  if (span <= 0 || settings.count <= 1) return settings.frameStart;
  return settings.frameStart + ((index + 0.5) / settings.count) * span;
}
