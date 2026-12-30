import type { CadDesign, CadRecomputeResult } from '@dockflow/client/lib/cad-types';
import { assemblyRequest, hasAssembly } from '../cad-assembly';
import { cadKernelInstalled, kernelUnavailableResult } from '../cad-kernel';
import { kernel } from './kernel';
import { prepareDesign } from './prepare-design';
import type { PreparedDesign } from './shared';

export async function recomputeDesign(
  userId: string,
  document: CadDesign,
  prepared: PreparedDesign,
): Promise<CadRecomputeResult> {
  if (!cadKernelInstalled()) return kernelUnavailableResult();
  if (hasAssembly(document)) {
    const { instances } = await assemblyRequest(userId, prepared.document, prepareDesign);
    return kernel<CadRecomputeResult>({ op: 'assembly', instances });
  }
  return kernel<CadRecomputeResult>({ op: 'recompute', design: prepared.document });
}
