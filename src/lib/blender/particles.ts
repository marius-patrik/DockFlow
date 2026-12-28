/** Particles & Hair engine (slice 28, parity §10). Pure +
 * deterministic: server evaluation is authoritative, the client runs
 * the same code as viewport echo. Contract:
 * docs/plans/blender-particles.md. */

/** Split into declaration parts under ./particles/ so no single file is a god-file. */
export {
  PARTICLE_PARENT_CAP,
  PARTICLE_CHILD_CAP,
  defaultParticleSettings,
  normalizeParticleSystems,
  PARTICLE_CATALOGUE,
  meshForParticleObject,
} from './particles/part-01';
export type {
  ParticleSettingsPatch,
  EvaluatedParticle,
  EvaluatedStrand,
  ParticleEvaluation,
} from './particles/part-01';
export { evaluateParticleSystem } from './particles/part-02';
export type {
  ParticleOperator,
  ParticleOperatorOptions,
  ParticleOperatorResult,
} from './particles/part-02';
export { applyParticleOperator } from './particles/part-03';
