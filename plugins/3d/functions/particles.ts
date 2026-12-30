/** Particles & Hair engine (slice 28, parity §10). Pure +
 * deterministic: server evaluation is authoritative, the client runs
 * the same code as viewport echo. Contract:
 * .agents/notes/requirements/blender-particles.md. */

export { applyParticleOperator } from './particles/apply-particle-operator';
export { evaluateParticleSystem } from './particles/evaluate-particle-system';
export { normalizeParticleSystems } from './particles/normalize-particle-systems';
export { PARTICLE_CATALOGUE } from './particles/particle-catalogue';
export type {
  ParticleOperator,
  ParticleOperatorOptions,
} from './particles/particle-operator-types';
