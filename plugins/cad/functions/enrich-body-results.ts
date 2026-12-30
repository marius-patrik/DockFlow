import type { CadBodyResult, CadDesign, CadKernelBody, CadRecomputeResult } from '../cad-types';
import { reconcileBodies } from './reconcile-bodies';

/** Enrich a kernel recompute/assembly result with body metadata. */
export function enrichBodyResults(
  design: CadDesign,
  result: CadRecomputeResult,
): CadRecomputeResult {
  const kernelBodies = (result as { bodies?: CadKernelBody[] }).bodies;
  if (result.assembly) {
    const bodies: CadBodyResult[] = [];
    for (const instance of result.assembly.instances) {
      const componentId = instance.instanceId === '__root__' ? undefined : instance.instanceId;
      bodies.push(...reconcileBodies(design, instance.bodies ?? [], componentId));
    }
    return { ...result, bodies };
  }
  if (kernelBodies) return { ...result, bodies: reconcileBodies(design, kernelBodies) };
  return result;
}
