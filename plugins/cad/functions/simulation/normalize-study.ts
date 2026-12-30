import type { CadSimulationStudy } from '../../cad-types';
import { clamp } from './clamp';

export function normalizeStudy(study: CadSimulationStudy): CadSimulationStudy {
  return {
    ...study,
    divisions: Math.round(clamp(study.divisions ?? 8, 2, 14)),
    loads: (study.loads ?? []).slice(0, 100),
    constraints: (study.constraints ?? []).slice(0, 100),
    contacts: (study.contacts ?? []).slice(0, 50),
    connectors: (study.connectors ?? []).slice(0, 50),
    ambientC: clamp(study.ambientC ?? 20, -273, 2000),
    timeSteps: Math.round(clamp(study.timeSteps ?? 10, 1, 100)),
    durationS: clamp(study.durationS ?? 60, 0.001, 1e7),
    cycles: clamp(study.cycles ?? 1e6, 1, 1e12),
    massTargetFraction: clamp(study.massTargetFraction ?? 0.7, 0.05, 1),
  };
}
