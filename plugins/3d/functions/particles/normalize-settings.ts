import type { BlenderParticleSettings, BlenderParticleType } from '../scene-types';
import { clamp } from './clamp';
import { defaultParticleSettings } from './default-particle-settings';
import { PARTICLE_PARENT_CAP, type ParticleSettingsPatch } from './particle-catalogue';

export function normalizeSettings(
  raw: ParticleSettingsPatch | undefined,
  type: BlenderParticleType,
): BlenderParticleSettings {
  const d = defaultParticleSettings(type);
  const defined = Object.fromEntries(
    Object.entries(raw ?? {}).filter(([, value]) => value !== undefined),
  );
  const s = { ...d, ...defined } as BlenderParticleSettings;
  const pick = <T extends string>(value: T, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value) ? value : fallback;
  return {
    count: Math.round(clamp(s.count, 0, PARTICLE_PARENT_CAP, d.count)),
    frameStart: clamp(s.frameStart, -10000, 100000, d.frameStart),
    frameEnd: clamp(s.frameEnd, -10000, 100000, d.frameEnd),
    lifetime: clamp(s.lifetime, 1, 100000, d.lifetime),
    lifetimeRandom: clamp(s.lifetimeRandom, 0, 1, 0),
    emitFrom: pick(s.emitFrom, ['faces', 'verts', 'volume'] as const, d.emitFrom),
    distribution: pick(s.distribution, ['jittered', 'random', 'grid'] as const, d.distribution),
    velocityNormal: clamp(s.velocityNormal, -1000, 1000, d.velocityNormal),
    velocityTangent: clamp(s.velocityTangent, -1000, 1000, 0),
    velocityObject: clamp(s.velocityObject, -1000, 1000, 0),
    velocityRandom: clamp(s.velocityRandom, 0, 1000, 0),
    physicsType: pick(
      s.physicsType,
      ['newtonian', 'keyed', 'boids', 'fluid', 'none'] as const,
      'newtonian',
    ),
    mass: clamp(s.mass, 0.001, 10000, 1),
    drag: clamp(s.drag, 0, 10, 0),
    damping: clamp(s.damping, 0, 1, 0),
    brownian: clamp(s.brownian, 0, 100, 0),
    gravityWeight: clamp(s.gravityWeight, -10, 10, 1),
    subframes: Math.round(clamp(s.subframes, 1, 100, 1)),
    renderType: pick(
      s.renderType,
      ['halo', 'line', 'path', 'object', 'collection', 'none'] as const,
      d.renderType,
    ),
    size: clamp(s.size, 0, 100, d.size),
    scaleRandom: clamp(s.scaleRandom, 0, 1, 0),
    rotation: clamp(s.rotation, -Math.PI * 8, Math.PI * 8, 0),
    materialSlot: Math.round(clamp(s.materialSlot, 0, 1024, 0)),
    ...(typeof s.instanceObjectId === 'string' && s.instanceObjectId
      ? { instanceObjectId: s.instanceObjectId.slice(0, 100) }
      : {}),
    ...(typeof s.instanceCollection === 'string' && s.instanceCollection
      ? { instanceCollection: s.instanceCollection.slice(0, 200) }
      : {}),
    childrenType: pick(s.childrenType, ['none', 'simple', 'interpolated'] as const, 'none'),
    childrenDisplay: Math.round(clamp(s.childrenDisplay, 0, 1000, 10)),
    childrenRender: Math.round(clamp(s.childrenRender, 0, 10000, 100)),
    clump: clamp(s.clump, -1, 1, 0),
    roughness: clamp(s.roughness, 0, 10, 0),
    kink: pick(s.kink, ['none', 'curl', 'radial', 'wave', 'braid', 'spiral'] as const, 'none'),
    kinkAmount: clamp(s.kinkAmount, 0, 100, 1),
    kinkFrequency: clamp(s.kinkFrequency, 0, 100, 2),
    hairLength: clamp(s.hairLength, 0, 1000, 1),
    hairSegments: Math.round(clamp(s.hairSegments, 1, 64, 5)),
    hairSteps: Math.round(clamp(s.hairSteps, 1, 32, 3)),
    rootRadius: clamp(s.rootRadius, 0, 10, 0.01),
    tipRadius: clamp(s.tipRadius, 0, 10, 0.005),
    closeTip: s.closeTip === true,
    dynamicsMass: clamp(s.dynamicsMass, 0, 100, 0.3),
    dynamicsStiffness: clamp(s.dynamicsStiffness, 0, 1, 0.5),
    dynamicsDamping: clamp(s.dynamicsDamping, 0, 1, 0.5),
    pinGoal: clamp(s.pinGoal, 0, 1, 0),
    ...(typeof s.densityGroup === 'string' && s.densityGroup
      ? { densityGroup: s.densityGroup.slice(0, 200) }
      : {}),
    ...(typeof s.lengthGroup === 'string' && s.lengthGroup
      ? { lengthGroup: s.lengthGroup.slice(0, 200) }
      : {}),
  };
}
