/** Particles & Hair engine (slice 28, parity §10). Pure +
 * deterministic: server evaluation is authoritative, the client runs
 * the same code as viewport echo. Contract:
 * .agents/notes/requirements/blender-particles.md. */

/** Split into declaration parts under ./particles/ so no single file is a god-file. */
export {
  normalizeParticleSystems,
  PARTICLE_CATALOGUE,
} from './particles/part-01';
export type {
  ParticleOperator,
  ParticleOperatorOptions,
} from './particles/part-02';
export { evaluateParticleSystem } from './particles/part-02';
export { applyParticleOperator } from './particles/part-03';
