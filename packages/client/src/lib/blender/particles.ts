import type { ParticleOperator, ParticleOperatorOptions } from '@dockflow/plugin-3d/functions/particles/particle-operator-types';
/** Particles & Hair engine (slice 28, parity §10). Pure +
 * deterministic: server evaluation is authoritative, the client runs
 * the same code as viewport echo. Contract:
 * .agents/requirements/blender-particles.md. */

/** Split into declaration parts under ./particles/ so no single file is a god-file. */
export {
  normalizeParticleSystems,
  PARTICLE_CATALOGUE,
} from '@dockflow/plugin-3d/functions/particles/part-01';
export type {
  ParticleOperator,
  ParticleOperatorOptions,
} from '@dockflow/plugin-3d/functions/particles/part-02';
export { evaluateParticleSystem } from '@dockflow/plugin-3d/functions/particles/part-02';
export { applyParticleOperator } from '@dockflow/plugin-3d/functions/particles/part-03';
