/** Particles & Hair engine (slice 28, parity §10). Pure +
 * deterministic: server evaluation is authoritative, the client runs
 * the same code as viewport echo. Contract:
 * docs/plans/blender-particles.md. */

export type {
  EvaluatedParticle,
  EvaluatedStrand,
  ParticleEvaluation,
  ParticleSettingsPatch,
} from './particles/part-01';
/** Split into declaration parts under ./particles/ so no single file is a god-file. */
export {
  defaultParticleSettings,
  meshForParticleObject,
  normalizeParticleSystems,
  PARTICLE_CATALOGUE,
  PARTICLE_CHILD_CAP,
  PARTICLE_PARENT_CAP,
} from './particles/part-01';
export type {
  ParticleOperator,
  ParticleOperatorOptions,
  ParticleOperatorResult,
} from './particles/part-02';
export { evaluateParticleSystem } from './particles/part-02';
export { applyParticleOperator } from './particles/part-03';
