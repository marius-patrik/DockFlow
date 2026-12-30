import type { CadGenerativeStudy, CadSimulationStudy } from '../cad-types';

export function loadCaseStudy(
  study: CadGenerativeStudy,
  loadCase: CadGenerativeStudy['loadCases'][number],
  materialId: string,
): CadSimulationStudy {
  return {
    id: `${study.id}-${loadCase.id}`,
    name: loadCase.name,
    type: 'static',
    materialId,
    divisions: study.divisions,
    loads: loadCase.loads,
    constraints: loadCase.constraints,
  };
}
