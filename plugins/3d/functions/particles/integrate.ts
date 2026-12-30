import { hash01 } from '../geometry-nodes';
import type { BlenderParticleSystem, Vec3 } from '../scene-types';
import { add } from './add';
import { type EmissionSample, FPS, GRAVITY } from './particle-catalogue';
import { scale } from './scale';

export function integrate(
  system: BlenderParticleSystem,
  sample: EmissionSample,
  velocity: Vec3,
  index: number,
  ageFrames: number,
): { position: Vec3; velocity: Vec3 } {
  const { settings, seed } = system;
  let position = [...sample.position] as Vec3;
  let current = [...velocity] as Vec3;
  const steps = Math.min(20000, Math.max(0, Math.floor(ageFrames * settings.subframes)));
  const dt = 1 / (FPS * settings.subframes);
  const acceleration = scale(GRAVITY, (settings.gravityWeight * 1) / settings.mass);
  for (let step = 0; step < steps; step++) {
    current = add(current, scale(acceleration, dt));
    if (settings.brownian) {
      const jitter: Vec3 = [
        hash01(seed, index * 131 + step, 11) * 2 - 1,
        hash01(seed, index * 131 + step, 12) * 2 - 1,
        hash01(seed, index * 131 + step, 13) * 2 - 1,
      ];
      current = add(current, scale(jitter, settings.brownian * Math.sqrt(dt)));
    }
    const decay = Math.exp(-settings.drag * dt) * Math.max(0, 1 - settings.damping * dt * FPS);
    current = scale(current, decay);
    position = add(position, scale(current, dt));
  }
  // Fractional remainder of the final frame.
  const remainder = (ageFrames * settings.subframes - steps) / settings.subframes;
  if (remainder > 0) position = add(position, scale(current, remainder / FPS));
  return { position, velocity: current };
}
