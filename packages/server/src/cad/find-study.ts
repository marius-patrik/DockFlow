import type { CadDesign, CadSimulationStudy } from '@dockflow/plugin-cad/functions/cad-types';
import { TRPCError } from '@trpc/server';

export function findStudy(document: CadDesign, studyId: string): CadSimulationStudy {
  const study = (document.simulationStudies ?? []).find((entry) => entry.id === studyId);
  if (!study) throw new TRPCError({ code: 'NOT_FOUND', message: `unknown study ${studyId}` });
  return study;
}
