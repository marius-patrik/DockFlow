import { solveSimulation, studyMaterial } from '@dockflow/plugin-cad/functions/simulation';
import type { CadDesign, CadSimulationStudy } from '@dockflow/plugin-cad/functions/cad-types';
import { TRPCError } from '@trpc/server';
import { simulationMesh } from './simulation-mesh';

export async function runStudy(userId: string, document: CadDesign, study: CadSimulationStudy) {
  try {
    const mesh = await simulationMesh(userId, document, study);
    return solveSimulation({ mesh, study, material: studyMaterial(document, study) });
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'simulation failed',
    });
  }
}
