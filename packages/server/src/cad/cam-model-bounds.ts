import type { CadCamBounds, CadDesign, CadRecomputeResult } from '@dockflow/plugin-cad/functions/cad-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { assemblyRequest } from '../assembly-request';
import { cadKernelInstalled } from '../cad-kernel-installed';
import { hasAssembly } from '../has-assembly';
import { kernel } from './kernel';
import { prepareDesign } from './prepare-design';
import { prepareDesignWithReport } from './prepare-design-with-report';

/** Model bounds from a kernel recompute, for CAM stock-from-body. */
export async function camModelBounds(
  userId: string,
  document: CadDesign,
): Promise<CadCamBounds | null> {
  if (!cadKernelInstalled() || document.features.length === 0) return null;
  try {
    const prepared = prepareDesignWithReport(document);
    if (hasAssembly(document)) {
      const { instances } = await assemblyRequest(userId, prepared.document, prepareDesign);
      const result = await kernel<CadRecomputeResult>({ op: 'assembly', instances });
      return result.mass.bbox;
    }
    const result = await kernel<CadRecomputeResult>({
      op: 'recompute',
      design: prepared.document,
    });
    return result.mass.bbox;
  } catch (error) {
    ignoreCaughtError(
      'cam model bounds in shared',
      error,
      'bounds are optional metadata for the caller',
    );
    return null;
  }
}
