import type {
  CadDesign,
  CadRecomputeResult,
  CadSimulationStudy,
} from '@dockflow/plugin-cad/functions/cad-types';
import { assemblyRequest } from '../assembly-request';
import { hasAssembly } from '../has-assembly';
import { kernel } from './kernel';
import { prepareDesign } from './prepare-design';
import { prepareDesignWithReport } from './prepare-design-with-report';

/** Recompute (with study simplification suppressions) → mesh for §11. */
export async function simulationMesh(
  userId: string,
  document: CadDesign,
  study: CadSimulationStudy,
): Promise<{ positions: number[]; indices: number[] }> {
  const suppressed = new Set(study.suppressFeatureIds ?? []);
  const simplified: CadDesign = suppressed.size
    ? { ...document, features: document.features.filter((f) => !suppressed.has(f.id)) }
    : document;
  const prepared = prepareDesignWithReport(simplified);
  if (hasAssembly(simplified)) {
    const { instances } = await assemblyRequest(userId, prepared.document, prepareDesign);
    const result = await kernel<CadRecomputeResult>({ op: 'assembly', instances });
    return result.mesh;
  }
  const result = await kernel<CadRecomputeResult>({
    op: 'recompute',
    design: prepared.document,
  });
  return result.mesh;
}
